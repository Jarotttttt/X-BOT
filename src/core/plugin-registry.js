const DEDUP_TTL_MS = 10_000;
const MAX_RECENT_REACTIONS = 500;

function isHelpRequest(args = []) {
  const first = String(args[0] || "").toLowerCase();
  return (
    first === "--help" ||
    first === "-h" ||
    first === "help" ||
    args.some((arg) => String(arg).toLowerCase() === "--help" || String(arg).toLowerCase() === "-h")
  );
}

export function normalizeReactionText(text) {
  return text ? text.replace(/[\uFE00-\uFE0F]/g, "").trim() : "";
}

/**
 * Create a modular plugin registry for commands and reactions.
 */
export function createPluginRegistry() {
  const commands = new Map();
  const reactions = new Map();
  const recentReactions = new Map();

  function cleanupRecentReactions(now) {
    for (const [k, timestamp] of recentReactions.entries()) {
      if (now - timestamp >= DEDUP_TTL_MS) {
        recentReactions.delete(k);
      } else {
        break;
      }
    }

    while (recentReactions.size > MAX_RECENT_REACTIONS) {
      const oldestKey = recentReactions.keys().next().value;
      if (oldestKey !== undefined) {
        recentReactions.delete(oldestKey);
      } else {
        break;
      }
    }
  }

  function isDuplicateReaction(reaction) {
    const targetId = reaction?.key?.id;
    const rawText = reaction?.text;
    if (!targetId || !rawText) return true;

    const text = normalizeReactionText(rawText);
    const key = `${targetId}:${text}`;
    const now = Date.now();

    cleanupRecentReactions(now);

    const last = recentReactions.get(key);
    if (last !== undefined && now - last < DEDUP_TTL_MS) {
      return true;
    }

    recentReactions.set(key, now);
    return false;
  }

  return {
    /**
     * Register a text command and its aliases.
     * @param {{ name: string, aliases?: string[], groupOnly?: boolean, help?: string, handler: Function }} def
     */
    registerCommand(def) {
      const entry = {
        name: def.name.toLowerCase(),
        groupOnly: Boolean(def.groupOnly),
        ownerOnly: Boolean(def.ownerOnly),
        help: def.help || null,
        handler: def.handler,
      };
      commands.set(entry.name, entry);
      for (const alias of def.aliases ?? []) {
        commands.set(alias.toLowerCase(), entry);
      }
    },

    /**
     * Register a reaction handler for one or more emojis.
     * @param {{ emojis: string[], handler: Function }} def
     */
    registerReaction(def) {
      for (const emoji of def.emojis) {
        reactions.set(normalizeReactionText(emoji), def.handler);
      }
    },

    /**
     * Dispatch a parsed command.
     */
    async dispatchCommand(ctx, { command, args, jid, event }) {
      const entry = commands.get(command.toLowerCase());
      if (!entry) return false;
      // --help dicegat di sini, sebelum handler jalan — supaya
      // `!sw --help` tidak malah upload status "--help", `!clearsw --help`
      // tidak malah menghapus semua status, dan seterusnya. Dicek sebelum
      // groupOnly, supaya bantuan tetap bisa dibaca dari DM sekalipun
      // perintahnya khusus grup.
      if (isHelpRequest(args)) {
        const text =
          entry.help ||
          `❓ *!${entry.name}*\n\nTidak ada bantuan untuk perintah ini.\nKetik \`!menu\` untuk daftar perintah.`;
        try {
          await ctx?.sock?.message?.send(jid, { type: "text", text });
        } catch (err) {
          console.error("[registry] gagal kirim bantuan:", err?.message || err);
        }
        return true;
      }
      if (entry.groupOnly && !jid.endsWith("@g.us")) return false;
      await entry.handler(ctx, { jid, event, args, command });
      return true;
    },

    /**
     * Dispatch a reaction with deduplication.
     */
    async dispatchReaction(ctx, jid, reaction) {
      if (!reaction?.text || !reaction?.key?.id || isDuplicateReaction(reaction)) {
        return true;
      }
      const normalized = normalizeReactionText(reaction.text);
      console.log("[reaction]", reaction.text, "on target:", reaction.key.id);
      const handler = reactions.get(normalized);
      if (!handler) return false;
      return handler(ctx, { jid, reaction, emoji: normalized });
    },

    getRegisteredCommands() {
      return [...new Set(commands.values())].map((c) => c.name);
    },

    resolveCommandName(name) {
      const entry = commands.get(String(name || "").toLowerCase());
      return entry ? entry.name : null;
    },

    isOwnerOnlyCommand(name) {
      const entry = commands.get(String(name || "").toLowerCase());
      return Boolean(entry?.ownerOnly);
    },
  };
}
