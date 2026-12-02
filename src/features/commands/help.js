// Teks bantuan per perintah — sumber tunggal untuk `!<perintah> --help`
// dan `!help <perintah>`. Isinya diselaraskan dengan usage yang sudah ada
// di handler masing-masing (setpp, sw, prankcall, sprem, setprank, tema),
// supaya tidak ada dua versi cara pakai yang saling bertentangan.

export const COMMAND_HELP = {
  menu:
    "❓ *!menu / !help*\n\n" +
    "Menampilkan menu bot.\n\n" +
    "Cara pakai:\n" +
    "• `!menu`\n" +
    "• `!help <perintah>` — contoh: `!help sw`\n" +
    "• `!<perintah> --help` — contoh: `!sw --help`",

  addai:
    "🤖 *!addai*\n\n" +
    "Menambahkan Meta AI ke grup.\n\n" +
    "Cara pakai:\n" +
    "• `!addai`\n\n" +
    "Khusus grup.",

  setpp:
    "🖼️ *!setpp*\n\n" +
    "Mengganti foto profil bot.\n\n" +
    "Cara pakai:\n" +
    "• Reply pesan gambar dengan `!setpp`\n" +
    "• Kirim gambar dengan caption `!setpp`\n" +
    "• `!setpp https://example.com/foto.jpg`\n\n" +
    "Gambar di-resize dan dikompres ke JPEG 720×720, quality 80. " +
    "Gambar dari URL dibatasi maks. 10 MiB dan harus bertipe gambar.",

  sa:
    "🔊 *!sa* (alias: `!stickeraudio`)\n\n" +
    "Ubah video atau gambar menjadi sticker + audio mono.\n\n" +
    "Cara pakai:\n" +
    "• Reply audio/video dengan `!sa --save` (atau `--sv`) untuk simpan audio (24 jam)\n" +
    "• Reply video dengan `!sa [flags]` — otomatis ambil audio video (maks 25 detik)\n" +
    "• Reply gambar/stiker dengan `!sa [flags]` — pakai audio tersimpan\n\n" +
    "Flags (bisa digabung):\n" +
    "• `--crop` (`-c`) — crop center ke kotak\n" +
    "• `--prem` (`-p`) — tandai sticker premium\n" +
    "• `--static` — frame pertama saja (tidak animasi)\n" +
    "• `--mirror` — flip horizontal\n" +
    "• `--fps N` — atur FPS WebP (default 24, 1–30)\n" +
    "• `--dur N` — potong durasi detik (maks 25)\n" +
    "• `--q N` — kualitas WebP (1–100)",

  akses:
    "🔐 *!akses* (alias: `!allow`, `!izin`)\n\n" +
    "Mengatur perintah mana saja yang boleh dipakai oleh orang lain.\n\n" +
    "Di PM (langsung pilih fiturnya):\n" +
    "• `!akses` — lihat fitur yang diizinkan di PM ini\n" +
    "• `!akses add sa sprem menu` — izinkan fitur di PM ini\n" +
    "• `!akses del sa` / `!akses clear`\n\n" +
    "Di Grup (tag orang atau tulis nomor):\n" +
    "• `!akses add @user sa sprem`\n" +
    "• `!akses add 628xxx sa sprem`\n" +
    "• `!akses del @user sa` / `!akses clear [@user]`\n\n" +
    "Hanya bisa dijalankan oleh akun bot.",

  rvo:
    "👁️ *!rvo*\n\n" +
    "Reveal view-once: mengunduh dan mengirim ulang media view-once " +
    "menjadi media biasa (dibantu pendamping Android).\n\n" +
    "Cara pakai:\n" +
    "• Reply ke pesan view-once dengan `!rvo` (alias: `!vv`, `!vo`, `!viewonce`)\n" +
    "• `!rvo --dm` — kirim hasil reveal ke chat sendiri (DM)\n\n" +
    "Mendukung gambar, video, audio/PTT, video bulat (PTV), dokumen, dan stiker.",

  sw:
    "📱 *!sw*\n\n" +
    "Upload status WhatsApp.\n\n" +
    "Cara pakai:\n" +
    "• `!sw <teks>` — upload status teks.\n" +
    "• Reply gambar / video / audio dengan `!sw [caption]` — upload status media.\n" +
    "• `!sw hapus` — hapus status terakhir yang diupload lewat bot di sesi ini.\n" +
    "• `!sw clear` / `!sw hapus semua` — hapus semua status aktif.\n" +
    "• `!sw clear stop` — batalkan penghapusan yang sedang berjalan.\n\n" +
    "Gambar dioptimasi maks. 1280px ke JPEG quality 80, " +
    "audio dikonversi ke Opus Ogg 48kHz mono 64k.",

  clearsw:
    "🧹 *!clearsw*\n\n" +
    "Menghapus semua status aktif dalam 24 jam terakhir.\n\n" +
    "Cara pakai:\n" +
    "• `!clearsw`\n" +
    "• `!clearsw stop` — batalkan penghapusan yang sedang berjalan.\n\n" +
    "Alias: `!swclear`, `!delsw`, `!hapussw`. " +
    "Sama dengan `!sw clear`.",

  swspam:
    "🚀 *!swspam*\n\n" +
    "Upload status teks berurutan (spam status).\n\n" +
    "Cara pakai:\n" +
    "• `!swspam` — 100 status berisi angka 1 s/d 100.\n" +
    "• `!swspam 10` — 10 status berisi angka 1 s/d 10.\n" +
    "• `!swspam 10 Halo {n}` — 10 status, `{n}` diganti nomor urut.\n" +
    "• `!swspam stop` — hentikan spam yang sedang berjalan.\n\n" +
    "Alias: `!spamsw`. Jeda 600ms antar status.",

  swmusic:
    "🎵 *!swmusic*\n\n" +
    "Membuat status video musik 720×1280.\n\n" +
    "Cara pakai:\n" +
    "• Reply audio/video dengan `!swmusic --sv` untuk menyimpan audio (24 jam).\n" +
    "• `!swmusic [Judul Lagu | Nama Artis]` — pakai audio tersimpan & foto profil bot sebagai cover.\n" +
    "• Reply gambar dengan `!swmusic [Judul Lagu | Nama Artis]` — pakai gambar itu sebagai cover.\n\n" +
    "Alias: `!music`, `!swmusik`. Durasi maks. 25 detik.",

  buss:
    "💼 *!buss / !card*\n\n" +
    "Mengirim kartu sapaan bisnis (business greeting card).\n\n" +
    "Cara pakai:\n" +
    "• `!buss` — kartu default.\n" +
    "• `!buss teks | judul | body`\n" +
    "• `!buss --text Halo --title Judul --body Isi --url https://wa.me/628xxx --img https://example.com/foto.jpg`\n\n" +
    "Flag: `--text`/`--t`, `--title`, `--body`, `--url`, `--img`/`--image`.\n" +
    "Gambar diambil dari flag `--img`, gambar dengan caption, gambar yang di-reply, " +
    "atau foto profil bot.",

  sprem:
    "⭐ *!sprem*\n\n" +
    "Mengirim ulang stiker dengan flag premium.\n\n" +
    "Cara pakai:\n" +
    "• Reply stiker dengan `!sprem`\n" +
    "• `!sprem 628xxx` — kirim stiker premium ke nomor tersebut.\n\n" +
    "Alias: `!stickerpremium`, `!premiumsticker`. " +
    "Kalau gagal, dikirim ulang sebagai stiker biasa.",

  listbungkam:
    "📋 *!listbungkam*\n\n" +
    "Menampilkan daftar user yang sedang di-mute beserta waktu mute-nya (WIB).\n\n" +
    "Cara pakai:\n" +
    "• `!listbungkam`\n\n" +
    "Alias: `!listmute`. Ketik / react 🤫 pada pesan user untuk unmute.",

  prankcall:
    "📞 *!prankcall*\n\n" +
    "Melakukan panggilan suara VOIP ke target, lalu menyuntikkan audio prank " +
    "saat panggilan diangkat.\n\n" +
    "Cara pakai:\n" +
    "• `!prankcall 628xxxxxxxxxx`\n" +
    "• `!prankcall @tagTarget`\n\n" +
    "Alias: `!prank`. Audio default `assets/anticall.mp3`. " +
    "Ganti suara dengan `!setprank`.",

  setprank:
    "🎙️ *!setprank*\n\n" +
    "Menyimpan audio prank call.\n\n" +
    "Cara pakai:\n" +
    "• Reply pesan audio / voice note (VN) dengan `!setprank`\n\n" +
    "Alias: `!setsuara`. Audio disimpan sebagai `assets/prankcall_custom.mp3` " +
    "dan dipakai oleh `!prankcall`.",

  theme:
    "🎨 *!tema / !theme*\n\n" +
    "Mengubah tema / wallpaper grup.\n\n" +
    "Cara pakai:\n" +
    "• `!tema pink` / `!tema #FF2400` — warna / preset.\n" +
    "• `!tema preset pink bubble royal-blue` — preset + bubble.\n" +
    "• `!tema list` — lihat 49 preset tema.\n" +
    "• Kirim / reply foto dengan `!tema` — pakai foto itu sebagai wallpaper.\n" +
    "• `!tema https://example.com/wallpaper.jpg`\n" +
    "• `!tema ... --dim=0.5` — atur kegelapan wallpaper (0–1, khusus wallpaper media).\n" +
    "• `!tema clear` / `!tema reset` — hapus tema.\n\n" +
    "Alias: `!thema`. Khusus grup, hanya admin / pembuat grup / owner. " +
    "Foto maks. 10 MiB, maks. 20 MP, JPEG / PNG / WebP.",
};

const COMMAND_ALIASES = {
  help: "menu",
  upsw: "sw",
  status: "sw",
  swclear: "clearsw",
  delsw: "clearsw",
  hapussw: "clearsw",
  spamsw: "swspam",
  music: "swmusic",
  swmusik: "swmusic",
  card: "buss",
  stickerpremium: "sprem",
  premiumsticker: "sprem",
  listmute: "listbungkam",
  prank: "prankcall",
  setsuara: "setprank",
  tema: "theme",
  thema: "theme",
};

export function getCommandHelp(name) {
  const key = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/^!/, "");
  if (!key) return null;
  return COMMAND_HELP[COMMAND_ALIASES[key] || key] || null;
}

export function isHelpRequest(args = []) {
  const first = String(args[0] || "").toLowerCase();
  // "help" hanya di posisi pertama, supaya `!sw help` tidak bentrok
  // dengan status teks — tapi `--help` / `-h` di posisi mana pun
  // tetap dianggap permintaan bantuan, karena tidak ada perintah
  // yang sah memakai flag itu sebagai data.
  return (
    first === "--help" ||
    first === "-h" ||
    first === "help" ||
    args.some((arg) => String(arg).toLowerCase() === "--help" || String(arg).toLowerCase() === "-h")
  );
}
