import sharp from "sharp";
import { unwrapAll } from "../../shared/utils.js";

async function compressImage(buffer) {
  const meta = await sharp(buffer).metadata();
  const exceeds = (meta.width || 0) > 720 || (meta.height || 0) > 720;
  return sharp(buffer)
    .resize(exceeds ? { width: 720, height: 720, fit: "inside" } : undefined)
    .jpeg({ quality: 80 })
    .toBuffer();
}

async function fetchImageFromUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (contentType && !contentType.startsWith("image/")) return null;
    const arrayBuf = await res.arrayBuffer();
    if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > 10 * 1024 * 1024) return null;
    return Buffer.from(arrayBuf);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const USAGE =
  "❌ *Format salah!*\n" +
  "Cara pakai `!setpp`:\n" +
  "• Reply pesan gambar dengan `!setpp`\n" +
  "• Kirim gambar dengan caption `!setpp`\n" +
  "• `!setpp https://example.com/foto.jpg`";

export async function setProfilePictureCommand(sock, jid, event, args = []) {
  const reply = (text) => sock.message.send(jid, { type: "text", text });

  try {
    const urlArg = (args?.[0] || "").trim();
    let buffer = null;

    if (urlArg && /^https?:\/\//i.test(urlArg)) {
      buffer = await fetchImageFromUrl(urlArg);
      if (!buffer) {
        return reply("❌ Gagal mengunduh gambar dari URL. Pastikan URL-nya valid dan mengarah ke file gambar.");
      }
    } else {
      const current = unwrapAll(event.message);
      if (current?.imageMessage) {
        buffer = Buffer.from(await sock.message.downloadBytes(current));
      } else {
        const quoted = event.message?.extendedTextMessage?.contextInfo?.quotedMessage;
        const unwrappedQuoted = unwrapAll(quoted);
        if (unwrappedQuoted?.imageMessage) {
          buffer = Buffer.from(await sock.message.downloadBytes(unwrappedQuoted));
        }
      }
    }

    if (!buffer || buffer.length === 0) {
      return reply(USAGE);
    }

    let compressed;
    try {
      compressed = await compressImage(buffer);
    } catch (err) {
      return reply(`❌ File bukan gambar yang valid: ${err.message}`);
    }

    await sock.profile.setProfilePicture(compressed);
    return reply("✅ Foto profil bot berhasil diganti.");
  } catch (err) {
    console.error("[setpp] gagal:", err?.message || err);
    return reply(`❌ Gagal: ${err?.message || err}`);
  }
}
