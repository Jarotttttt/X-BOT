import { toUserJid, unwrapAll } from "../../shared/utils.js";

function extractContextInfo(message) {
  const msg = unwrapAll(message) || {};
  for (const val of Object.values(msg)) {
    if (val && typeof val === "object" && val.contextInfo?.stanzaId) {
      return val.contextInfo;
    }
  }
  return null;
}

function unwrapViewOnce(message) {
  let cur = message;
  let isViewOnce = false;

  for (let i = 0; i < 6 && cur; i++) {
    const vo =
      cur.viewOnceMessage ||
      cur.viewOnceMessageV2 ||
      cur.viewOnceMessageV2Extension;
    if (vo?.message) {
      isViewOnce = true;
      cur = vo.message;
      continue;
    }
    const wrap =
      cur.ephemeralMessage ||
      cur.documentWithCaptionMessage ||
      cur.editedMessage;
    if (wrap?.message) {
      cur = wrap.message;
      continue;
    }
    break;
  }

  if (!cur) return { cur: null, type: null, media: null, isViewOnce: false };

  let type = null;
  let media = null;
  if (cur.imageMessage) {
    type = "image";
    media = cur.imageMessage;
  } else if (cur.videoMessage) {
    type = "video";
    media = cur.videoMessage;
  } else if (cur.ptvMessage) {
    type = "ptv";
    media = cur.ptvMessage;
  } else if (cur.audioMessage) {
    type = "audio";
    media = cur.audioMessage;
  } else if (cur.documentMessage) {
    type = "document";
    media = cur.documentMessage;
  } else if (cur.stickerMessage) {
    type = "sticker";
    media = cur.stickerMessage;
  }

  if (media?.viewOnce) isViewOnce = true;

  return { cur, type, media, isViewOnce };
}

function hasDownloadableKeys(media) {
  return Boolean(media?.directPath && media?.mediaKey instanceof Uint8Array);
}

/**
 * !rvo [--dm] — Reveal view-once media (gambar, video, audio/PTT, PTV, dokumen, stiker).
 */
export async function rvoCommand(sock, jid, event, repos, args = []) {
  try {
    const tokens = Array.isArray(args)
      ? args.map((t) => String(t).trim().toLowerCase())
      : [];
    const sendToDm = tokens.includes("--dm") || tokens.includes("-d");
    const creds = sock.getCredentials?.();
    const dmJid = creds?.meJid ? toUserJid(creds.meJid) : null;
    const targetJid = sendToDm && dmJid ? dmJid : jid;

    const ctx = extractContextInfo(event?.message);
    if (!ctx?.stanzaId) {
      await sock.message.send(jid, {
        type: "text",
        text: "👁️ *!rvo*\n\nReply pesan view-once dengan `!rvo` (atau `!rvo --dm` untuk kirim ke chat sendiri).",
      });
      return;
    }

    const stored =
      repos?.messages?.get?.(jid, ctx.stanzaId) ??
      repos?.messages?.getByKeyId?.(ctx.stanzaId) ??
      null;

    const sources = [];
    if (stored?.message) sources.push(["database bot", stored.message]);
    if (ctx.quotedMessage) sources.push(["quoted", ctx.quotedMessage]);

    const unwrapped = sources.map(([label, src]) => ({
      label,
      ...unwrapViewOnce(src),
    }));

    const anyViewOnce = unwrapped.some((u) => u.isViewOnce);
    if (!anyViewOnce) {
      await sock.message.send(jid, {
        type: "text",
        text: "Pesan yang di-reply bukan view-once.",
      });
      return;
    }

    let buffer = null;
    let found = null;
    const notes = [];

    for (const u of unwrapped) {
      if (!u.type || !u.media) {
        notes.push(`${u.label}: tidak ada media di dalam`);
        continue;
      }
      if (!hasDownloadableKeys(u.media)) {
        notes.push(`${u.label}: mediaKey/directPath ter-strip`);
        continue;
      }
      try {
        const bytes = await sock.message.downloadBytes(u.cur);
        buffer = Buffer.from(bytes);
        if (buffer.length > 0) {
          found = u;
          break;
        }
      } catch (err) {
        notes.push(`${u.label}: gagal download (${err?.message || err})`);
        buffer = null;
      }
    }

    if (!found || !buffer) {
      const dbStatus = stored?.message ? "ketemu tapi gagal/ter-strip" : "TIDAK ketemu";
      await sock.message.send(jid, {
        type: "text",
        text:
          `❌ Media asli view-once tidak ditemukan.\n` +
          `Diagnosa: pesan asli di database bot: ${dbStatus}\n` +
          (notes.length ? `Detail: ${notes.join("; ")}` : ""),
      });
      return;
    }

    const { type, media } = found;
    if (type === "image") {
      await sock.message.send(targetJid, {
        type: "image",
        media: buffer,
        mimetype: media.mimetype || "image/jpeg",
        ...(media.caption ? { caption: media.caption } : {}),
      });
    } else if (type === "video" || type === "ptv") {
      await sock.message.send(targetJid, {
        type: "video",
        media: buffer,
        mimetype: media.mimetype || "video/mp4",
        ...(media.caption ? { caption: media.caption } : {}),
      });
    } else if (type === "audio") {
      await sock.message.send(targetJid, {
        type: "audio",
        media: buffer,
        mimetype: media.mimetype || "audio/ogg; codecs=opus",
        ptt: Boolean(media.ptt),
      });
    } else if (type === "document") {
      await sock.message.send(targetJid, {
        type: "document",
        media: buffer,
        mimetype: media.mimetype || "application/octet-stream",
        fileName: media.fileName || "file",
        ...(media.caption ? { caption: media.caption } : {}),
      });
    } else if (type === "sticker") {
      await sock.message.send(targetJid, {
        type: "sticker",
        media: buffer,
        mimetype: media.mimetype || "image/webp",
        isAnimated: Boolean(media.isAnimated),
      });
    }
  } catch (err) {
    console.error("[rvo] error:", err);
    await sock.message
      .send(jid, {
        type: "text",
        text: `❌ !rvo gagal: ${err?.message || String(err)}`,
      })
      .catch(() => {});
  }
}
