export async function menuCommand(sock, jid) {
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
• !tema

*Reactions:*
• 👾 Hapus
• 🤫 Mute
• 👍 Teks
• ❤️ Edit
• 💚 Notif
• ⭐ Stiker
• 🗿 Spam`;

  try {
    await sock.message.send(jid, {
      type: "text",
      text: menuText,
    });
  } catch (err) {
    console.error("[menu] gagal kirim menu:", err?.message || err);
  }
}
