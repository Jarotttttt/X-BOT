import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import sharp from "sharp";
import { delay, toUserJid } from "zapo-js";
import { unwrapAll } from "../../shared/utils.js";

const execFileAsync = promisify(execFile);
const DEFAULT_AUDIO_PATH = path.resolve(import.meta.dirname, "../../../assets/anticall.mp3");

function findTag(node, tag) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findTag(child, tag);
      if (hit) return hit;
    }
    return null;
  }
  if (node.tag === tag) return node;
  return findTag(node.content, tag);
}

async function getFallbackCover(sock) {
  try {
    const creds = sock?.getCredentials?.();
    const meJid = creds?.meJid ? toUserJid(creds.meJid) : null;
    if (meJid) {
      const pic = await sock.profile.getProfilePicture(meJid, "image");
      if (pic?.url) {
        const res = await fetch(pic.url);
        if (res.ok) return Buffer.from(await res.arrayBuffer());
      }
    }
  } catch {
    // ignore and use solid color fallback
  }
  return sharp({
    create: { width: 720, height: 1280, channels: 3, background: { r: 24, g: 28, b: 36 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

async function uploadMusicArtwork(sock, coverBuffer) {
  const plain = await sharp(coverBuffer)
    .resize(480, 480, { fit: "cover" })
    .jpeg({ quality: 85 })
    .toBuffer();

  const mediaKey = crypto.randomBytes(32);
  const expanded = Buffer.from(
    crypto.hkdfSync("sha256", mediaKey, Buffer.alloc(32), Buffer.from("WhatsApp Music Artwork Keys"), 112),
  );
  const iv = expanded.subarray(0, 16);
  const cipher = crypto.createCipheriv("aes-256-cbc", expanded.subarray(16, 48), iv);
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const mac = crypto
    .createHmac("sha256", expanded.subarray(48, 80))
    .update(iv)
    .update(enc)
    .digest()
    .subarray(0, 10);
  const ciphertext = Buffer.concat([enc, mac]);
  const artToken = crypto.createHash("sha256").update(ciphertext).digest("base64url");
  const shaPlain = crypto.createHash("sha256").update(plain).digest();
  const shaEnc = crypto.createHash("sha256").update(ciphertext).digest();

  for (let i = 0; i < 6; i++) {
    const mcRes = await sock.queryWithContext(
      "sw-music.media",
      {
        tag: "iq",
        attrs: { type: "set", xmlns: "w:m", to: "s.whatsapp.net" },
        content: [{ tag: "media_conn", attrs: {} }],
      },
      30_000,
    );
    const mc = findTag(mcRes, "media_conn");
    const hosts = (mc?.content || []).filter((n) => n?.tag === "host").map((n) => n.attrs.hostname);
    const host = hosts[i % hosts.length] || hosts[0];
    if (host && mc?.attrs?.auth) {
      const url = `https://${host}/newsletter/newsletter-music-artwork/${artToken}?auth=${encodeURIComponent(mc.attrs.auth)}&token=${artToken}`;
      const up = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: ciphertext,
      });
      if (up.status === 200) {
        const data = await up.json().catch(() => null);
        if (data?.direct_path) {
          return {
            directPath: data.direct_path,
            url: data.url || `https://${host}${data.direct_path}`,
            shaPlain,
            shaEnc,
            mediaKey,
          };
        }
      }
    }
    await delay(1000);
  }
  throw new Error("Gagal upload artwork musik ke WhatsApp");
}

export async function swMusicCommand(sock, jid, event, args, repos) {
  const reply = (text) => sock.message.send(jid, { type: "text", text });

  if (!sock?.status?.send || !sock?.message?.upload) {
    return reply("❌ Fitur Status WhatsApp tidak didukung pada bot client.");
  }

  const recipients = repos.contacts.getStatusRecipients();
  if (!recipients || recipients.length === 0) {
    return reply("❌ Daftar kontak penerima kosong.");
  }

  const rawArgs = args.join(" ").trim();
  const [titlePart, artistPart] = rawArgs.split("|").map((s) => s.trim());
  const title = titlePart || "Music Status";
  const artist = artistPart || "X-BOT";

  const unwrappedEvent = unwrapAll(event.message);
  const quoted = unwrappedEvent?.extendedTextMessage?.contextInfo?.quotedMessage;
  const unwrappedQuoted = unwrapAll(quoted);

  let audioBuffer = null;
  let coverBuffer = null;
  let seconds = 15;

  try {
    if (unwrappedQuoted?.audioMessage) {
      audioBuffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
      seconds = Math.min(25, Math.max(1, Number(unwrappedQuoted.audioMessage.seconds) || 15));
    } else if (unwrappedQuoted?.imageMessage) {
      coverBuffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
    }

    if (!audioBuffer) {
      audioBuffer = await fs.readFile(DEFAULT_AUDIO_PATH);
    }
    if (!coverBuffer) {
      coverBuffer = await getFallbackCover(sock);
    }

    await reply(`⏳ *Membuat Status Musik...*\n• Lagu: *${title}* — _${artist}_\n• Durasi: *${seconds}s*`);

    const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "swmusic-"));
    let videoBuffer;
    try {
      const coverPath = path.join(workDir, "cover.jpg");
      const audioPath = path.join(workDir, "audio.bin");
      const outPath = path.join(workDir, "clip.mp4");

      const preparedCover = await sharp(coverBuffer)
        .resize(720, 1280, { fit: "cover" })
        .jpeg({ quality: 90 })
        .toBuffer();

      await fs.writeFile(coverPath, preparedCover);
      await fs.writeFile(audioPath, audioBuffer);

      await execFileAsync(ffmpegStatic || "ffmpeg", [
        "-y",
        "-loop",
        "1",
        "-i",
        coverPath,
        "-i",
        audioPath,
        "-filter_complex",
        "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=25,format=yuv420p[v]",
        "-map",
        "[v]",
        "-map",
        "1:a",
        "-t",
        String(seconds),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "27",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-ar",
        "44100",
        "-movflags",
        "+faststart",
        outPath,
      ]);

      videoBuffer = await fs.readFile(outPath);
    } finally {
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }

    const [art, uploadedVideo] = await Promise.all([
      uploadMusicArtwork(sock, coverBuffer),
      sock.message.upload(videoBuffer, { type: "video", mimetype: "video/mp4" }),
    ]);

    const songId = String(crypto.randomInt(100_000_000, 999_999_999));

    const result = await sock.status.send({
      content: {
        videoMessage: {
          url: uploadedVideo.url,
          directPath: uploadedVideo.directPath,
          mediaKey: uploadedVideo.mediaKey,
          fileSha256: uploadedVideo.fileSha256,
          fileEncSha256: uploadedVideo.fileEncSha256,
          fileLength: uploadedVideo.fileLength,
          mediaKeyTimestamp: Math.floor(Date.now() / 1000),
          mimetype: "video/mp4",
          seconds,
          width: 720,
          height: 1280,
          contextInfo: {
            statusSourceType: 1,
            statusAttributions: [
              {
                type: 3,
                music: {
                  authorName: artist,
                  songId,
                  title,
                  author: artist,
                  artistAttribution: "",
                  isExplicit: false,
                },
              },
            ],
          },
          annotations: [
            {
              embeddedContent: {
                embeddedMusic: {
                  songId,
                  author: artist,
                  title,
                  artistAttribution: "",
                  isExplicit: false,
                  musicSongStartTimeInMs: 0,
                  derivedContentStartTimeInMs: 0,
                  overlapDurationInMs: seconds * 1000,
                  artworkDirectPath: art.directPath,
                  artworkUrl: art.url,
                  artworkSha256: art.shaPlain,
                  artworkEncSha256: art.shaEnc,
                  artworkMediaKey: art.mediaKey,
                },
              },
              embeddedAction: true,
            },
          ],
        },
      },
      recipients,
      statusSetting: "contacts",
    });

    if (result?.id) {
      repos.statuses.insert(result.id, Math.floor(Date.now() / 1000));
    }

    return reply(`✅ *Status Musik Berhasil Diunggah!*\n• Lagu: *${title}* — _${artist}_\n• Stanza ID: \`${result?.id || "-"}\``);
  } catch (err) {
    console.error("[swmusic] error:", err?.message || err);
    return reply(`❌ Gagal membuat status musik: ${err?.message || err}`);
  }
}
