import { unwrapAll } from "../../shared/utils.js";

function getQuotedOrSelf(event) {
  const msg = unwrapAll(event?.message) || {};
  const quoted = msg.extendedTextMessage?.contextInfo?.quotedMessage;
  if (quoted) return unwrapAll(quoted) || {};
  return msg;
}

/**
 * !sprem [nomor] — Kirim ulang stiker yang di-reply dengan mencoba menyisipkan flag premium.
 */
export async function spremCommand(sock, jid, event, args) {
  const content = getQuotedOrSelf(event);
  const sticker = content?.stickerMessage;

  if (!sticker) {
    await sock.message.send(jid, {
      type: "text",
      text:
        "⭐ *Sticker Premium*\n\n" +
        "Reply stiker yang mau dijadikan premium!\n\n" +
        "Penggunaan: *!sprem*\n" +
        "Atau kirim ke nomor lain: *!sprem 628xxx*",
    });
    return;
  }

  const mime = sticker.mimetype || "";
  if (mime && !/webp/i.test(mime)) {
    await sock.message.send(jid, {
      type: "text",
      text: "Yang di-reply harus stiker (webp).",
    });
    return;
  }

  let targetJid = jid;
  const num = String(args || "")
    .trim()
    .replace(/[^0-9]/g, "");
  if (num) {
    targetJid = `${num}@s.whatsapp.net`;
  }

  try {
    const bytes = await sock.message.downloadBytes(content);
    const buffer = Buffer.from(bytes);

    let sent = null;
    let method = "normal";

    try {
      sent = await sock.message.send(targetJid, {
        type: "sticker",
        media: buffer,
        mimetype: "image/webp",
        isAnimated: sticker.isAnimated || false,
        premium: 1,
        isAiSticker: false,
        isAvatar: false,
        isLottie: false,
      });
      method = "sticker+premium-fields";
    } catch (e1) {
      console.log("[sprem] send dengan premium fields gagal:", e1?.message || e1);
      sent = await sock.message.send(targetJid, {
        type: "sticker",
        media: buffer,
        mimetype: "image/webp",
      });
      method = "sticker-normal";
    }

    const id = sent?.key?.id || sent?.id || sent?.messageId;
    await sock.message.send(jid, {
      type: "text",
      text:
        `✅ Stiker terkirim\n` +
        `Metode: \`${method}\`\n` +
        (id ? `ID: \`${id}\`\n` : "") +
        (targetJid !== jid ? `Ke: ${targetJid}\n` : ""),
    });
  } catch (err) {
    console.error("[sprem]", err);
    await sock.message.send(jid, {
      type: "text",
      text: `❌ Gagal:\n${err?.message || String(err)}`,
    });
  }
}
