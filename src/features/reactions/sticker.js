import { delay } from "zapo-js";
import { unwrapAll } from "../../shared/utils.js";

const DEFAULT_ANNOTATION_STICKER = {
  url: "https://mmg.whatsapp.net/v/t62.15575-24/818766779_1129097639778153_6590267083545743956_n.enc?ccb=11-4&oh=01_Q5Aa5gHNe2HdbLE-cWkJXND2kbQ-dPCK_OUE8yMZftwYLe7BsQ&oe=6ADAC196&_nc_sid=5e03e0&mms3=true",
  fileSha256: Buffer.from("Uoa2mnXeustnlPHuKU4SBDRzKn/Tfi7Yn8zDAbYCnos=", "base64"),
  fileEncSha256: Buffer.from("L2lSGKLAk7SXkVhBHuNwy2gyET1OhAcR8O7hTmFx0Ss=", "base64"),
  mediaKey: Buffer.from("rsI+FYArjYdzSdlGH4R6G5OUviYNZmBrFvoAitAlI7U=", "base64"),
  mimetype: "application/was",
  directPath: "/v/t62.15575-24/818766779_1129097639778153_6590267083545743956_n.enc?ccb=11-4&oh=01_Q5Aa5gHNe2HdbLE-cWkJXND2kbQ-dPCK_OUE8yMZftwYLe7BsQ&oe=6ADAC196&_nc_sid=5e03e0",
  isLottie: true,
};

function getActiveSticker(repos) {
  try {
    return repos.moderation.getAnnotationSticker() ?? DEFAULT_ANNOTATION_STICKER;
  } catch {
    return DEFAULT_ANNOTATION_STICKER;
  }
}

export function registerStickerReactions(registry) {
  registry.registerReaction({
    emojis: ["⭐"],
    async handler({ repos }, { jid, reaction }) {
      const targetId = reaction?.key?.id;
      if (!targetId) return true;

      const stored = repos.messages.get(jid, targetId);
      const msg = unwrapAll(stored?.message);
      if (!msg?.stickerMessage) {
        console.log("[sticker-annotation] target bukan pesan stiker atau tidak ditemukan di store");
        return true;
      }

      repos.moderation.setAnnotationSticker(msg.stickerMessage);
      console.log(`[sticker-annotation] stiker aktif berhasil disimpan via react ⭐ (${targetId})`);
      return true;
    },
  });

  registry.registerReaction({
    emojis: ["🗿"],
    async handler({ sock, repos }, { jid, reaction }) {
      const targetId = reaction?.key?.id;
      if (!targetId) return true;

      const sendto = reaction.key.remoteJid ?? jid;
      const stored = repos.messages.get(sendto, targetId);
      const parentKey = stored?.key ?? {
        remoteJid: sendto,
        id: targetId,
        fromMe: reaction.key.fromMe ?? false,
        ...(sendto.endsWith("@g.us") && reaction.key.participant
          ? { participant: reaction.key.participant }
          : {}),
      };

      const stickerMessage = getActiveSticker(repos);
      const count = 20;
      const intervalMs = 200;

      for (let i = 0; i < count; i++) {
        try {
          await sock.message.send(sendto, {
            messageContextInfo: {
              messageAssociation: {
                associationType: 11,
                parentMessageKey: parentKey,
              },
            },
            stickerMessage,
          });
        } catch (err) {
          console.error("[sticker-annotation] gagal kirim:", err?.message || err);
          break;
        }
        if (i < count - 1) await delay(intervalMs);
      }
      return true;
    },
  });
}
