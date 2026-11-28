import { spawn } from "node:child_process";
import ffmpegStatic from "ffmpeg-static";
import sharp from "sharp";
import { delay } from "zapo-js";
import { unwrapAll, deserializeMessage, isSelf } from "../../shared/utils.js";

function convertToStatusOpus(inputBuffer) {
  if (inputBuffer.subarray(0, 4).toString("ascii") === "OggS") {
    return Promise.resolve(inputBuffer);
  }

  return new Promise((resolve, reject) => {
    const ffmpegBin = ffmpegStatic || "ffmpeg";
    const proc = spawn(ffmpegBin, [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      "pipe:0",
      "-vn",
      "-map_metadata",
      "-1",
      "-c:a",
      "libopus",
      "-b:a",
      "64k",
      "-ar",
      "48000",
      "-ac",
      "1",
      "-f",
      "ogg",
      "pipe:1",
    ]);

    const chunks = [];
    let errText = "";

    proc.stdout.on("data", (d) => chunks.push(d));
    proc.stderr.on("data", (d) => {
      errText += d.toString();
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code !== 0 || chunks.length === 0) {
        return reject(new Error(errText.slice(-300) || `ffmpeg exited with code ${code}`));
      }
      resolve(Buffer.concat(chunks));
    });

    proc.stdin.on("error", () => {});
    proc.stdin.end(inputBuffer);
  });
}

let lastUploadedStatusId = null;
let isClearing = false;
let stopClearing = false;

async function optimizeStatusImage(buffer) {
  try {
    const meta = await sharp(buffer).metadata();
    const exceeds = (meta.width || 0) > 1280 || (meta.height || 0) > 1280;
    return await sharp(buffer)
      .resize(exceeds ? { width: 1280, height: 1280, fit: "inside", withoutEnlargement: true } : undefined)
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch (err) {
    console.warn("[sw] gagal optimasi gambar, menggunakan raw buffer:", err?.message || err);
    return buffer;
  }
}

export async function clearAllStatusCommand(sock, jid, args = [], repos) {
  const reply = (text) => sock.message.send(jid, { type: "text", text });

  if (!sock?.status?.revokeStatus) {
    return reply("❌ Fitur Status WhatsApp tidak didukung pada bot client.");
  }

  const sub = (args[0] || "").toLowerCase();
  if (sub === "stop" || sub === "batal" || sub === "cancel") {
    if (!isClearing) {
      return reply("ℹ️ Tidak ada proses penghapusan status yang sedang berjalan.");
    }
    stopClearing = true;
    return reply("🛑 *Permintaan stop diterima.* Menghentikan penghapusan status...");
  }

  if (isClearing) {
    return reply("⚠️ Proses penghapusan status sedang berjalan! Ketik `!sw clear stop` untuk membatalkan.");
  }

  const recipients = repos.contacts.getStatusRecipients();
  if (!recipients || recipients.length === 0) {
    return reply("❌ Daftar kontak penerima status kosong.");
  }

  const threshold = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
  const recentRecords = repos.statuses.getRecent(threshold);
  const ids = new Set(recentRecords.map((r) => r.id));

  try {
    const rawStatusMessages = repos.messages.getRecentStatusMessages(threshold);
    for (const row of rawStatusMessages) {
      try {
        const msg = deserializeMessage(row.raw);
        if (msg?.key?.fromMe || isSelf(msg?.key, sock)) {
          if (row.key_id) ids.add(row.key_id);
        }
      } catch (err) {
        void err;
      }
    }
  } catch (err) {
    void err;
  }

  if (lastUploadedStatusId) {
    ids.add(lastUploadedStatusId);
  }

  const idList = Array.from(ids);
  if (idList.length === 0) {
    return reply("ℹ️ Tidak ada status aktif yang tercatat dalam 24 jam terakhir.");
  }

  isClearing = true;
  stopClearing = false;

  await reply(
    `⏳ *Menemukan ${idList.length} status aktif.*\n` +
      `Memulai proses penghapusan semua status...\n\n` +
      `_Ketik \`!sw clear stop\` untuk membatalkan._`,
  );

  let deletedCount = 0;
  let failedCount = 0;

  try {
    for (let i = 0; i < idList.length; i++) {
      if (stopClearing) {
        break;
      }

      const statusId = idList[i];
      try {
        await sock.status.revokeStatus({
          messageId: statusId,
          recipients,
          statusSetting: "contacts",
        });
        deletedCount++;
        repos.statuses.deleteById(statusId);
      } catch (err) {
        console.error(`[sw] gagal revoke status ${statusId}:`, err?.message || err);
        failedCount++;
      }

      if (i < idList.length - 1) {
        await delay(200);
      }
    }

    lastUploadedStatusId = null;

    const statusNote = stopClearing ? "🛑 *Dihentikan oleh user!*" : "🎉 *Selesai!*";
    return reply(
      `${statusNote}\n\n` +
        `• Berhasil dihapus: *${deletedCount} status*\n` +
        `• Gagal: *${failedCount} status*`,
    );
  } catch (err) {
    console.error("[sw] fatal error revoke all:", err?.message || err);
    return reply(`❌ Error saat menghapus status: ${err?.message || err}`);
  } finally {
    isClearing = false;
    stopClearing = false;
  }
}

export async function statusCommand(sock, jid, event, args, repos) {
  const reply = (text) => sock.message.send(jid, { type: "text", text });

  if (!sock?.status?.send) {
    return reply("❌ Fitur Status WhatsApp tidak didukung atau belum siap pada bot client.");
  }

  const subCommand = (args[0] || "").toLowerCase();
  const subArg = (args[1] || "").toLowerCase();

  if (
    subCommand === "clear" ||
    subCommand === "deleteall" ||
    subCommand === "hapussemua" ||
    (subCommand === "hapus" && subArg === "semua")
  ) {
    const forwardedArgs = subCommand === "hapus" && subArg === "semua" ? args.slice(2) : args.slice(1);
    return clearAllStatusCommand(sock, jid, forwardedArgs, repos);
  }

  if (subCommand === "hapus" || subCommand === "revoke" || subCommand === "delete") {
    if (!lastUploadedStatusId) {
      return reply("❌ Belum ada status yang diunggah melalui bot pada sesi ini. Gunakan `!sw clear` untuk menghapus semua status.");
    }

    try {
      const recipients = repos.contacts.getStatusRecipients();
      await sock.status.revokeStatus({
        messageId: lastUploadedStatusId,
        recipients,
        statusSetting: "contacts",
      });
      const deletedId = lastUploadedStatusId;
      repos.statuses.deleteById(deletedId);
      lastUploadedStatusId = null;
      return reply(`✅ Status dengan ID \`${deletedId}\` berhasil dihapus.`);
    } catch (err) {
      console.error("[sw] gagal revoke status:", err?.message || err);
      return reply(`❌ Gagal menghapus status: ${err?.message || err}`);
    }
  }

  const recipients = repos.contacts.getStatusRecipients();
  if (!recipients || recipients.length === 0) {
    return reply("❌ Daftar kontak penerima kosong. Pastikan database kontak bot terisi.");
  }

  try {
    const unwrappedEvent = unwrapAll(event.message);
    const quoted = unwrappedEvent?.extendedTextMessage?.contextInfo?.quotedMessage;
    const unwrappedQuoted = unwrapAll(quoted);

    let content = null;

    if (unwrappedQuoted?.imageMessage) {
      const rawBuffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
      const optimized = await optimizeStatusImage(rawBuffer);
      const caption = args.join(" ").trim() || unwrappedQuoted.imageMessage.caption || undefined;
      content = {
        type: "image",
        media: optimized,
        mimetype: "image/jpeg",
        ...(caption && { caption }),
      };
    } else if (unwrappedQuoted?.videoMessage) {
      const buffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
      const caption = args.join(" ").trim() || unwrappedQuoted.videoMessage.caption || undefined;
      const mimetype = unwrappedQuoted.videoMessage.mimetype || "video/mp4";
      content = {
        type: "video",
        media: buffer,
        mimetype,
        ...(caption && { caption }),
      };
    } else if (
      unwrappedQuoted?.audioMessage ||
      unwrappedQuoted?.documentMessage?.mimetype?.startsWith("audio/")
    ) {
      const rawBuffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
      const opusBuffer = await convertToStatusOpus(rawBuffer);
      const audioMeta = unwrappedQuoted.audioMessage;
      content = {
        type: "audio",
        media: opusBuffer,
        mimetype: "audio/ogg; codecs=opus",
        ptt: true,
        seconds: audioMeta?.seconds || 1,
        waveform:
          audioMeta?.waveform && opusBuffer === rawBuffer
            ? audioMeta.waveform
            : Buffer.alloc(64, 30),
        backgroundArgb: 0xff1f2c34,
      };
    }

    if (!content) {
      const text = args.join(" ").trim();
      if (!text) {
        return reply(
          "❌ *Format Penggunaan !sw*\n\n" +
            "• `!sw <teks>` : Upload status berupa teks.\n" +
            "• Reply gambar/video/audio dengan `!sw [caption]` : Upload status media.\n" +
            "• `!sw hapus` : Hapus status terakhir yang diupload.\n" +
            "• `!sw clear` / `!sw hapus semua` : Hapus semua status aktif.\n\n" +
            `_Target penerima aktif: ${recipients.length} kontak._`,
        );
      }
      content = {
        type: "text",
        text,
      };
    }

    await reply(`⏳ *Mengunggah Status WhatsApp...*\nMendistribusikan ke *${recipients.length} kontak aktif*...`);

    const result = await sock.status.send({
      content,
      recipients,
      statusSetting: "contacts",
    });

    if (result?.id) {
      lastUploadedStatusId = result.id;
      repos.statuses.insert(result.id, Math.floor(Date.now() / 1000));
    }

    return reply(
      `✅ *Status WhatsApp Berhasil Diunggah!*\n` +
        `• Tipe: _${content.type}_\n` +
        `• Stanza ID: \`${result?.id || "-"}\`\n` +
        `• Penerima: *${recipients.length} kontak*\n\n` +
        `_Ketik \`!sw hapus\` untuk menghapus status ini atau \`!sw clear\` untuk menghapus semua._`,
    );
  } catch (err) {
    console.error("[sw] gagal upload status:", err?.message || err);
    return reply(`❌ Gagal mengunggah status: ${err?.message || err}`);
  }
}
