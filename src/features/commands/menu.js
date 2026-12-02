import { getCommandHelp } from "./help.js";

export async function menuCommand(sock, jid, args = []) {
  const target = String(args[0] || "").trim();

  // !menu <perintah> / !help <perintah> — tampilkan bantuan perintah itu.
  if (target) {
    const helpText = getCommandHelp(target);
    const text = helpText
      ? helpText
      : `❌ Perintah *!${target.replace(/^!/, "")}* tidak ditemukan.\n\nKetik \`!menu\` untuk daftar perintah.`;
    try {
      await sock.message.send(jid, { type: "text", text });
    } catch (err) {
      console.error("[menu] gagal kirim bantuan perintah:", err?.message || err);
    }
    return;
  }

  const menuText = `*X-BOT*

*Commands:*
• !menu
• !sw
• !clearsw
• !swspam
• !swmusic
• !buss
• !listbungkam
• !prankcall
• !setprank
• !addai
• !setpp
• !rvo
• !sprem
• !tema

*Reactions:*
• 👾 Hapus
• 🤫 Mute
• 👍 Teks
• ❤️ Edit
• 💚 Notif
• ⭐ Stiker
• 🗿 Spam
• 💎 Premium

_Ketik \`!help <perintah>\` atau \`!<perintah> --help\` untuk cara pakai, contoh: \`!sw --help\`_`;

  try {
    await sock.message.send(jid, {
      type: "text",
      text: menuText,
    });
  } catch (err) {
    console.error("[menu] gagal kirim menu:", err?.message || err);
  }
}
