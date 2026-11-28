import { unwrapAll } from "../../shared/utils.js";

/**
 * React 💎 ke pesan stiker untuk mengirim ulang stiker tersebut dengan flag premium: 1.
 */
export function registerSpremReaction(registry) {
  registry.registerReaction({
    emojis: ["💎"],
    async handler({ sock, repos }, { jid, reaction }) {
      const targetId = reaction?.key?.id;
      if (!targetId) return true;

      const sendto = reaction.key.remoteJid ?? jid;
      const stored = repos.messages.get(sendto, targetId) ?? repos.messages.getByKeyId(targetId);
      const msg = unwrapAll(stored?.message);
      const sticker = msg?.stickerMessage;

      if (!sticker) {
        console.log(
          "[sprem-react] target bukan pesan stiker atau tidak ditemukan di store:",
          stored ? Object.keys(msg || {}) : "NOT_FOUND",
        );
        return true;
      }

      try {
        const bytes = await sock.message.downloadBytes(msg);
        const buffer = Buffer.from(bytes);

        try {
          await sock.message.send(sendto, {
            type: "sticker",
            media: buffer,
            mimetype: "image/webp",
            isAnimated: sticker.isAnimated || false,
            premium: 1,
            isAiSticker: false,
            isAvatar: false,
            isLottie: false,
          });
        } catch (e1) {
          console.log("[sprem-react] send dengan premium fields gagal:", e1?.message || e1);
          await sock.message.send(sendto, {
            type: "sticker",
            media: buffer,
            mimetype: "image/webp",
          });
        }
      } catch (err) {
        console.error("[sprem-react] gagal:", err?.message || err);
      }

      return true;
    },
  });
}
