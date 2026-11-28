import { isSelf, toUserJid } from "../../shared/utils.js";
import { silentDelete } from "../moderation/silent-delete.js";

function getTargetJids(repos, key) {
  if (!key) return [];
  const rawJids = [
    key.participant,
    key.participantAlt,
    key.remoteJid,
    key.remoteJidAlt,
  ]
    .map(toUserJid)
    .filter(Boolean);

  const allJids = new Set(rawJids);
  for (const jid of rawJids) {
    const contact = repos.contacts.resolve(jid);
    if (contact?.lid_jid) allJids.add(contact.lid_jid);
    if (contact?.pn_jid) allJids.add(contact.pn_jid);
  }
  return [...allJids];
}

export function isKeyMuted(repos, key) {
  return getTargetJids(repos, key).some((jid) => repos.moderation.isMuted(jid));
}

export function registerMuteReaction(registry) {
  registry.registerReaction({
    emojis: ["🤫"],
    async handler({ sock, repos }, { jid, reaction }) {
      if (!jid.endsWith("@g.us")) return false;
      const targetId = reaction?.key?.id;
      if (!targetId) return true;

      const stored = repos.messages.get(jid, targetId);
      const targetKey = stored?.key ?? reaction.key;
      if (!targetKey || isSelf(targetKey, sock)) return true;

      const participantJids = [targetKey.participant, targetKey.participantAlt]
        .map(toUserJid)
        .filter(Boolean);
      const jidsToToggle = new Set(participantJids);
      for (const pj of participantJids) {
        const contact = repos.contacts.resolve(pj);
        if (contact?.lid_jid) jidsToToggle.add(contact.lid_jid);
        if (contact?.pn_jid) jidsToToggle.add(contact.pn_jid);
      }

      if (jidsToToggle.size === 0) return true;

      const currentlyMuted = [...jidsToToggle].some((j) =>
        repos.moderation.isMuted(j),
      );

      for (const j of jidsToToggle) {
        if (currentlyMuted) repos.moderation.unmute(j);
        else repos.moderation.mute(j);
      }

      if (!currentlyMuted) {
        await silentDelete(sock, { jid: reaction.key.remoteJid ?? jid, id: targetId });
      }
      return true;
    },
  });
}
