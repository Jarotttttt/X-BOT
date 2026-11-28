import { silentDelete } from "../moderation/silent-delete.js";

export function registerDeleteReaction(registry) {
  registry.registerReaction({
    emojis: ["👾"],
    async handler({ sock }, { jid, reaction }) {
      if (!jid.endsWith("@g.us")) return false;
      const targetId = reaction?.key?.id;
      if (!targetId) return true;
      await silentDelete(sock, { jid: reaction.key.remoteJid ?? jid, id: targetId });
      return true;
    },
  });
}
