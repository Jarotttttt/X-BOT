import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import {
  getSavedAudioPath,
  stickerAudioCommand,
  stickerToWebp,
} from "../src/features/commands/sticker-audio.js";

test("stickerToWebp returns original buffer when no transform flags are given", async () => {
  const input = Buffer.from("RIFFxxxxWEBPVP8XANIMANMFfake-animated-webp");
  const out = await stickerToWebp(input, {});
  assert.equal(out, input);
});

test("stickerToWebp transforms WebP cleanly with sharp when --mirror or --static is passed", async () => {
  const sample = await sharp({
    create: { width: 128, height: 128, channels: 4, background: { r: 10, g: 200, b: 50, alpha: 1 } },
  })
    .webp()
    .toBuffer();

  const out = await stickerToWebp(sample, { mirror: true, static: true, crop: true });
  assert.ok(Buffer.isBuffer(out) && out.length > 0);
  const meta = await sharp(out).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 512);
  assert.equal(meta.height, 512);
});

test("stickerAudioCommand injects saved audio into a replied animated sticker", async () => {
  const fakeSender = `test_sa_${Date.now()}@lid`;
  const event = {
    key: { remoteJid: "123@g.us", participant: fakeSender, fromMe: true },
    message: {
      extendedTextMessage: {
        text: "!sa",
        contextInfo: {
          quotedMessage: {
            stickerMessage: {
              mimetype: "image/webp",
              isAnimated: true,
              directPath: "/s",
              mediaKey: new Uint8Array(32).fill(1),
            },
          },
        },
      },
    },
  };

  const savedPath = getSavedAudioPath(event, "123@g.us");
  await fs.mkdir(path.dirname(savedPath), { recursive: true });
  await fs.writeFile(savedPath, Buffer.from("fake-ogg-opus-audio"));

  const uploads = [];
  const sends = [];
  const mockSock = {
    message: {
      downloadBytes: async () => Buffer.from("RIFFxxxxWEBPVP8XANIMfake"),
      upload: async (buf, opts) => {
        uploads.push({ buf, opts });
        return {
          url: `https://mmg.whatsapp.net/${opts.type}`,
          directPath: `/v/${opts.type}`,
          mediaKey: new Uint8Array(32).fill(2),
          mimetype: opts.mimetype,
          fileSha256: new Uint8Array(32).fill(3),
          fileEncSha256: new Uint8Array(32).fill(4),
          fileLength: buf.length,
          mediaKeyTimestamp: 1700000000,
        };
      },
      send: async (jid, payload, options) => {
        sends.push({ jid, payload, options });
        return { key: { id: "sent-sa-1" } };
      },
    },
  };

  try {
    await stickerAudioCommand(mockSock, "123@g.us", event, []);
  } finally {
    await fs.unlink(savedPath).catch(() => {});
  }

  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].opts.type, "sticker");
  assert.equal(uploads[1].opts.type, "audio");
  assert.equal(sends.length, 1);
  assert.equal(sends[0].payload.stickerMessage.isAnimated, true);
  assert.ok(sends[0].payload.stickerMessage.audioMessage);
  assert.ok(sends[0].payload.audioStickerMessage.message.stickerMessage);
});
