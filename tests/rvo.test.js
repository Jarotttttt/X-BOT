import test from "node:test";
import assert from "node:assert/strict";

import { rvoCommand } from "../src/features/commands/rvo.js";
import { isViewOncePayload } from "../src/features/rvo/baileys-listener.js";

const FULL_IMAGE = {
  mimetype: "image/jpeg",
  caption: "rahasia",
  directPath: "/abc123",
  mediaKey: new Uint8Array(32).fill(7),
  fileSha256: new Uint8Array(32).fill(8),
  fileEncSha256: new Uint8Array(32).fill(9),
};

const STRIPPED_IMAGE = {
  mimetype: "image/jpeg",
  caption: "rahasia",
};

function makeSock() {
  const sent = [];
  return {
    sent,
    getCredentials: () => ({ meJid: "6280000@s.whatsapp.net" }),
    message: {
      send: async (jid, payload) => {
        sent.push({ jid, payload });
        return { key: { id: "sent-1" } };
      },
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

test("isViewOncePayload detects wrapped and flag-based view-once messages", () => {
  assert.equal(isViewOncePayload({ viewOnceMessageV2: { message: { imageMessage: {} } } }), true);
  assert.equal(
    isViewOncePayload({ ephemeralMessage: { message: { imageMessage: { viewOnce: true } } } }),
    true,
  );
  assert.equal(isViewOncePayload({ conversation: "halo" }), false);
  assert.equal(isViewOncePayload({ imageMessage: { mimetype: "image/jpeg" } }), false);
});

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

  const mediaSend = sock.sent.find((s) => s.payload.type === "image");
  assert.ok(mediaSend, "media harus terkirim");
  assert.equal(mediaSend.jid, "123@g.us");
  assert.equal(mediaSend.payload.media.toString(), "media-bytes");
  assert.equal(mediaSend.payload.caption, "rahasia");
  assert.ok(!sock.sent.some((s) => String(s.payload.text || "").includes("no downloadable media")));
});

test("rvo --dm mengirim media hasil reveal ke chat sendiri", async () => {
  const sock = makeSock();
  const quoted = {
    viewOnceMessageV2: { message: { imageMessage: { ...FULL_IMAGE } } },
  };
  const repos = { messages: { get: () => null, getByKeyId: () => null } };

  await rvoCommand(sock, "123@g.us", makeEvent(quoted), repos, ["--dm"]);

  const mediaSend = sock.sent.find((s) => s.payload.type === "image");
  assert.equal(mediaSend.jid, "6280000@s.whatsapp.net");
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
