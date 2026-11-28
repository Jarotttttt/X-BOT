import { unwrapAll } from "../../shared/utils.js";
import { fakeEdit } from "../moderation/fake-edit.js";

const DEFAULT_FAKE_TEXT = "HIDUP JOKOWI!";

function extractText(message) {
  const msg = unwrapAll(message);
  if (!msg) return null;
  const text =
    msg.conversation ??
    msg.extendedTextMessage?.text ??
    msg.imageMessage?.caption ??
    msg.videoMessage?.caption ??
    msg.documentMessage?.caption;

  return text?.trim() || null;
}

export function registerFakeTextReactions(registry) {
  registry.registerReaction({
    emojis: ["👍"],
    async handler({ repos }, { jid, reaction }) {
      const targetId = reaction?.key?.id;
      const stored = repos.messages.get(reaction?.key?.remoteJid ?? jid, targetId);
      const text = extractText(stored?.message);
      if (!targetId || !text) {
        console.log("[fakemsg] gagal set teks dari react: teks pesan target tidak ditemukan di store");
        return true;
      }
      repos.moderation.setFakeText(text);
      console.log(`[fakemsg] template teks berhasil disetel via react 👍: "${text}"`);
      return true;
    },
  });

  registry.registerReaction({
    emojis: ["❤", "❤️"],
    async handler({ sock, repos }, { jid, reaction }) {
      if (!jid.endsWith("@g.us")) return false;
      const targetId = reaction?.key?.id;
      if (!targetId) return true;
      const text = repos.moderation.getFakeText() || DEFAULT_FAKE_TEXT;
      await fakeEdit(sock, { jid: reaction.key.remoteJid ?? jid, id: targetId, text });
      return true;
    },
  });
}
