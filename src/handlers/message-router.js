import { isSelf, toUserJid, unwrapAll } from "../shared/utils.js";
import { silentDelete } from "../features/moderation/silent-delete.js";
import { isKeyMuted } from "../features/reactions/mute.js";

const PREFIX = "!";

function parseCommand(text) {
  if (!text || !text.startsWith(PREFIX)) return null;
  const [cmd, ...args] = text.slice(PREFIX.length).trim().split(/\s+/);
  if (!cmd) return null;
  return { command: cmd.toLowerCase(), args };
}

function extractCommandText(message) {
  const msg = unwrapAll(message);
  return (
    msg?.conversation ||
    msg?.extendedTextMessage?.text ||
    msg?.imageMessage?.caption ||
    msg?.videoMessage?.caption ||
    ""
  );
}

export function createMessageRouter({ registry, repos, cfg }) {
  async function handleMessage(event, sock) {
    try {
      const key = event?.key;
      const jid = key?.remoteJid;
      if (!jid || jid === "status@broadcast") return;

      const self = isSelf(key, sock);

      if (jid.endsWith("@g.us") && !self && key.id && isKeyMuted(repos, key)) {
        await silentDelete(sock, { jid, id: key.id });
        return;
      }

      if (self && event.message?.reactionMessage) {
        await registry.dispatchReaction(
          { sock, repos, cfg },
          jid,
          event.message.reactionMessage,
        );
      }

      const parsed = parseCommand(extractCommandText(event.message));
      if (parsed) {
        const canonical = registry.resolveCommandName?.(parsed.command) ?? parsed.command;
        let allowedForPublic = false;
        if (!self && !registry.isOwnerOnlyCommand?.(parsed.command) && repos?.access?.isAllowed) {
          const scopeJid = toUserJid(jid) || jid;
          const senderJid = toUserJid(key.participant || key.remoteJid) || key.participant || key.remoteJid;
          const contact = repos?.contacts?.resolve?.(senderJid);
          const candidates = [
            ...new Set([senderJid, contact?.lidJid, contact?.pnJid].filter(Boolean)),
          ];
          allowedForPublic = repos.access.isAllowed(scopeJid, candidates, canonical);
        }

        if (self || allowedForPublic) {
          await registry.dispatchCommand(
            { sock, repos, cfg, registry },
            { ...parsed, jid, event },
          );
        }
      }
    } catch (error) {
      console.error("[router] error in handleMessage:", error?.message || error);
    }
  }

  async function handleAddon(event, sock) {
    try {
      if (event?.kind !== "reaction" || !sock) return;
      const jid = event.key?.remoteJid;
      if (!jid || (!isSelf(event.key, sock) && !event.fromMe)) return;
      await registry.dispatchReaction(
        { sock, repos, cfg },
        jid,
        event.decrypted?.reaction,
      );
    } catch (error) {
      console.error("[router] error in handleAddon:", error?.message || error);
    }
  }

  return { handleMessage, handleAddon };
}
