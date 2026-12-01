import test from "node:test";
import assert from "node:assert/strict";

import { rvoCommand } from "../src/features/commands/rvo.js";

const FULL_IMAGE = {
  mimetype: "image/jpeg",
  caption: "rahasia",
  directPath: "/abc123",
  mediaKey: new Uint8Array(32).fill(7),
  fileSha256: new Uint8Array(32).fill(8),
  fileEncSha256: new Uint8Array(32).fill(9),
};

// Salinan quoted dari WhatsApp untuk view-once: medianya ada (jadi
// deteksi lama lolos) tapi directPath/mediaKey sudah di-strip —
// inilah yang dulu membuat downloadBytes melempar
// "message has no downloadable media".
const STRIPPED_IMAGE = {
  mimetype: "image/jpeg",
  caption: "rahasia",
};

function makeSock() {
  const sent = [];
  return {
    sent,
    message: {
      send: async (jid, payload) => {
        sent.push({ jid, payload });
        return { key: { id: "sent-1" } };
      },
      // Meniru zapo-js resolveMediaPayload: tanpa directPath/mediaKey
      // (Uint8Array) download gagal dengan pesan yang sama.
      downloadBytes: async (source) => {
        const media = source?.imageMessage || source?.videoMessage || source?.audioMessage;
        if (!media?.directPath || !(media?.mediaKey instanceof Uint8Array)) {
          throw new Error("message has no downloadable media");
        }
        return Buffer.from("media-bytes");
      },
    },
  };
}

function makeEvent(quotedMessage, stanzaId = "msg-vo-1") {
  return {
    message: {
      extendedTextMessage: {
        text: "!rvo",
        contextInfo: { quotedMessage, stanzaId },
      },
    },
  };
}

test("rvo memakai pesan asli dari store saat quoted sudah ter-strip", async () => {
  const sock = makeSock();
  const quoted = {
    viewOnceMessageV2: { message: { imageMessage: { ...STRIPPED_IMAGE } } },
  };
  const originalEvent = {
    key: { id: "msg-vo-1", remoteJid: "123@g.us" },
    message: {
      viewOnceMessageV2: { message: { imageMessage: { ...FULL_IMAGE } } },
    },
  };
  const repos = {
    messages: {
      get: (jid, keyId) => (keyId === "msg-vo-1" ? originalEvent : null),
      getByKeyId: () => null,
    },
  };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos);

  // Harus terkirim sebagai gambar, bukan gagal "no downloadable media".
  const mediaSend = sock.sent.find((s) => s.payload.type === "image");
  assert.ok(mediaSend, "media harus terkirim");
  assert.equal(mediaSend.payload.media.toString(), "media-bytes");
  assert.equal(mediaSend.payload.caption, "rahasia");
  assert.ok(!sock.sent.some((s) => String(s.payload.text || "").includes("no downloadable media")));
});

test("rvo tetap jalan dari quoted kalau quoted-nya lengkap dan store kosong", async () => {
  const sock = makeSock();
  const quoted = {
    viewOnceMessageV2: { message: { imageMessage: { ...FULL_IMAGE } } },
  };
  const repos = { messages: { get: () => null, getByKeyId: () => null } };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos);

  assert.ok(sock.sent.some((s) => s.payload.type === "image"));
});

test("rvo memberi pesan jelas kalau quoted ter-strip dan pesan asli tidak ada di store", async () => {
  const sock = makeSock();
  const quoted = {
    viewOnceMessageV2: { message: { imageMessage: { ...STRIPPED_IMAGE } } },
  };
  const repos = { messages: { get: () => null, getByKeyId: () => null } };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos);

  const reply = sock.sent.at(-1).payload.text;
  assert.match(reply, /Media asli view-once tidak ditemukan/);
  assert.match(reply, /Diagnosa: pesan asli di database bot: TIDAK ketemu/);
  assert.ok(!sock.sent.some((s) => s.payload.type === "image"));
});

test("rvo membuka view-once yang dibungkus ephemeralMessage", async () => {
  const sock = makeSock();
  const quoted = {
    ephemeralMessage: {
      message: {
        viewOnceMessageV2: { message: { imageMessage: { ...FULL_IMAGE } } },
      },
    },
  };
  const repos = { messages: { get: () => null, getByKeyId: () => null } };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos);

  assert.ok(sock.sent.some((s) => s.payload.type === "image"));
});

test("rvo menolak pesan yang bukan view-once", async () => {
  const sock = makeSock();
  const quoted = { imageMessage: { ...FULL_IMAGE } };
  const repos = { messages: { get: () => null, getByKeyId: () => null } };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos);

  assert.match(sock.sent.at(-1).payload.text, /bukan view-once/);
  assert.ok(!sock.sent.some((s) => s.payload.type === "image"));
});
