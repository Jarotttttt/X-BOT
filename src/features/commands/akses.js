import { toUserJid, unwrapAll } from "../../shared/utils.js";

function extractMentions(event) {
  const msg = unwrapAll(event?.message) || {};
  const mentioned = [];
  for (const val of Object.values(msg)) {
    const list = val?.contextInfo?.mentionedJid;
    if (Array.isArray(list)) {
      for (const j of list) {
        const norm = toUserJid(j);
        if (norm) mentioned.push(norm);
      }
    }
  }
  return [...new Set(mentioned)];
}

function parseGroupTargetsAndCommands(tokens, event) {
  const mentioned = extractMentions(event);
  const mentionedIds = new Set(mentioned.map((j) => j.split("@")[0].split(":")[0]));
  const users = new Set(mentioned);
  const commands = [];

  for (const token of tokens) {
    if (token.startsWith("@")) {
      const digits = token.slice(1).replace(/[^0-9]/g, "");
      if (digits.length >= 7 && !mentionedIds.has(digits)) {
        users.add(`${digits}@s.whatsapp.net`);
      }
      continue;
    }
    const digits = token.replace(/[^0-9]/g, "");
    if (digits.length >= 7 && /^\+?[0-9-]+$/.test(token)) {
      users.add(`${digits}@s.whatsapp.net`);
      continue;
    }
    commands.push(token);
  }

  return { users: [...users], commands };
}

function sendTextWithMentions(sock, jid, text, mentionedJid = []) {
  if (mentionedJid.length > 0) {
    return sock.message.send(jid, {
      extendedTextMessage: {
        text,
        contextInfo: { mentionedJid },
      },
    });
  }
  return sock.message.send(jid, { type: "text", text });
}

function formatMentionToken(userJid) {
  return `@${String(userJid).split("@")[0].split(":")[0]}`;
}

/**
 * !akses — Mengatur fitur/perintah apa saja yang boleh diakses oleh orang lain.
 * - Di PM: langsung pilih fiturnya (otomatis berlaku untuk lawan chat di PM tersebut).
 * - Di Grup: tag orang (@user) atau tulis nomornya + fitur yang diizinkan.
 */
export async function aksesCommand(sock, jid, event, args = [], repos, registry) {
  const accessRepo = repos?.access;
  if (!accessRepo) {
    await sock.message.send(jid, {
      type: "text",
      text: "❌ Repository akses belum tersedia.",
    });
    return;
  }

  const scopeJid = toUserJid(jid) || jid;
  const isGroup = jid.endsWith("@g.us");

  const tokens = Array.isArray(args)
    ? args.map((t) => String(t).trim()).filter(Boolean)
    : String(args || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

  const action = (tokens[0] || "list").toLowerCase();
  const rest = tokens.slice(1);

  if (action === "list" || action === "ls") {
    const available = registry
      ? registry
          .getRegisteredCommands()
          .filter((name) => !registry.isOwnerOnlyCommand(name))
          .map((name) => `!${name}`)
          .join(", ")
      : "-";

    if (!isGroup) {
      const allowed = accessRepo.list(scopeJid, scopeJid).map((r) => `• \`!${r.command}\``);
      await sock.message.send(jid, {
        type: "text",
        text:
          `🔐 *Akses Fitur (PM)*\n\n` +
          (allowed.length
            ? `Diizinkan di chat ini:\n${allowed.join("\n")}\n\n`
            : `Belum ada fitur yang diizinkan di chat ini.\n\n`) +
          `Perintah tersedia:\n${available}\n\n` +
          `Cara pakai:\n` +
          `• \`!akses add <fitur...>\`\n` +
          `• \`!akses del <fitur...>\`\n` +
          `• \`!akses clear\``,
      });
      return;
    }

    const rows = accessRepo.list(scopeJid);
    const byUser = new Map();
    for (const row of rows) {
      if (!byUser.has(row.user_jid)) byUser.set(row.user_jid, []);
      byUser.get(row.user_jid).push(`\`!${row.command}\``);
    }

    const lines = [];
    for (const [u, cmds] of byUser.entries()) {
      lines.push(`• ${formatMentionToken(u)}: ${cmds.join(", ")}`);
    }

    const mentionedJid = [...byUser.keys()];
    await sendTextWithMentions(
      sock,
      jid,
      `🔐 *Akses Fitur (Grup)*\n\n` +
        (lines.length
          ? `Daftar izin di grup ini:\n${lines.join("\n")}\n\n`
          : `Belum ada member yang diberi akses di grup ini.\n\n`) +
        `Perintah tersedia:\n${available}\n\n` +
        `Cara pakai:\n` +
        `• \`!akses add @user <fitur...>\`\n` +
        `• \`!akses add 628xxx <fitur...>\`\n` +
        `• \`!akses del @user <fitur...>\`\n` +
        `• \`!akses clear [@user]\``,
      mentionedJid,
    );
    return;
  }

  if (action === "clear" || action === "reset") {
    if (!isGroup) {
      const removed = accessRepo.clear(scopeJid, scopeJid);
      await sock.message.send(jid, {
        type: "text",
        text: `🔒 Semua akses di PM ini ditutup (${removed} fitur dihapus).`,
      });
      return;
    }

    const { users } = parseGroupTargetsAndCommands(rest, event);
    if (users.length > 0) {
      let total = 0;
      for (const u of users) total += accessRepo.clear(scopeJid, u);
      await sendTextWithMentions(
        sock,
        jid,
        `🔒 Akses ditutup untuk ${users.map(formatMentionToken).join(", ")} (${total} fitur dihapus).`,
        users,
      );
    } else {
      const removed = accessRepo.clear(scopeJid);
      await sock.message.send(jid, {
        type: "text",
        text: `🔒 Semua akses di grup ini ditutup (${removed} izin dihapus).`,
      });
    }
    return;
  }

  const isAdd = action === "add" || action === "+" || action === "on" || action === "allow";
  const isDel =
    action === "del" ||
    action === "rm" ||
    action === "-" ||
    action === "off" ||
    action === "hapus" ||
    action === "deny";

  if (!isAdd && !isDel) {
    await sock.message.send(jid, {
      type: "text",
      text: isGroup
        ? "🔐 *!akses (Grup)*\n\n" +
          "• `!akses add @user sa sprem` — izinkan member pakai fitur\n" +
          "• `!akses add 628xxx sa sprem` — izinkan lewat nomor\n" +
          "• `!akses del @user sa` — cabut izin\n" +
          "• `!akses clear [@user]` — tutup semua izin"
        : "🔐 *!akses (PM)*\n\n" +
          "• `!akses add sa sprem menu` — izinkan fitur di PM ini\n" +
          "• `!akses del sa sprem` — cabut izin\n" +
          "• `!akses clear` — tutup semua izin di PM ini",
    });
    return;
  }

  let targetUsers;
  let targetCommands;

  if (isGroup) {
    const parsed = parseGroupTargetsAndCommands(rest, event);
    targetUsers = parsed.users;
    targetCommands = parsed.commands;

    if (targetUsers.length === 0) {
      await sock.message.send(jid, {
        type: "text",
        text:
          `❌ Di grup, tag orangnya atau tulis nomornya.\n` +
          `Contoh: \`!akses ${isAdd ? "add" : "del"} @user sa sprem\``,
      });
      return;
    }
  } else {
    targetUsers = [scopeJid];
    targetCommands = rest;
  }

  if (targetCommands.length === 0) {
    await sock.message.send(jid, {
      type: "text",
      text: `❌ Sebutkan nama fiturnya. Contoh: \`!akses ${isAdd ? "add" : "del"} ${isGroup ? "@user " : ""}sa sprem\``,
    });
    return;
  }

  const updated = [];
  const rejected = [];

  for (const raw of targetCommands) {
    const clean = raw.toLowerCase().replace(/^!/, "");
    const canonical = registry?.resolveCommandName?.(clean) ?? clean;

    if (isAdd) {
      if (registry && !registry.resolveCommandName(clean)) {
        rejected.push(`!${clean} (tidak ditemukan)`);
        continue;
      }
      if (registry?.isOwnerOnlyCommand?.(canonical)) {
        rejected.push(`!${canonical} (khusus owner)`);
        continue;
      }
      for (const u of targetUsers) {
        accessRepo.allow(scopeJid, u, canonical);
      }
      updated.push(`!${canonical}`);
    } else {
      for (const u of targetUsers) {
        accessRepo.deny(scopeJid, u, canonical);
      }
      updated.push(`!${canonical}`);
    }
  }

  const who = isGroup ? ` untuk ${targetUsers.map(formatMentionToken).join(", ")}` : "";
  const lines = [];
  if (updated.length) {
    lines.push(
      isAdd
        ? `✅ Diizinkan${who}: ${updated.map((c) => `\`${c}\``).join(", ")}`
        : `🔒 Dicabut${who}: ${updated.map((c) => `\`${c}\``).join(", ")}`,
    );
  }
  if (rejected.length) {
    lines.push(`⚠️ Dilewati: ${rejected.join(", ")}`);
  }

  await sendTextWithMentions(
    sock,
    jid,
    lines.join("\n") || "Tidak ada perubahan.",
    isGroup ? targetUsers : [],
  );
}
