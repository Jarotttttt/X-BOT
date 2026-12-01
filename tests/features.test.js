import test from "node:test";
import assert from "node:assert/strict";

import { menuCommand } from "../src/features/commands/menu.js";
import { notifyReaction } from "../src/features/reactions/notify.js";

test("menuCommand sends minimalist menu text including !tema", async () => {
  let sent = null;
  const mockSock = {
    message: {
      send: async (jid, payload) => {
        sent = { jid, payload };
      },
    },
  };

  await menuCommand(mockSock, "123@g.us");
  assert.equal(sent.jid, "123@g.us");
  assert.equal(sent.payload.type, "text");
  assert.match(sent.payload.text, /^\*X-BOT\*/);
  assert.match(sent.payload.text, /• !tema/);
  assert.match(sent.payload.text, /• 👾 Hapus/);
  assert.ok(sent.payload.text.split("\n").length > 15);
});

test("menuCommand with a command name sends that command's help", async () => {
  let sent = null;
  const mockSock = {
    message: {
      send: async (jid, payload) => {
        sent = { jid, payload };
      },
    },
  };

  await menuCommand(mockSock, "123@g.us", ["sw"]);
  assert.equal(sent.jid, "123@g.us");
  assert.match(sent.payload.text, /!sw/);
  assert.match(sent.payload.text, /!sw <teks>/);

  await menuCommand(mockSock, "123@g.us", ["spamsw"]);
  assert.match(sent.payload.text, /!swspam/);

  await menuCommand(mockSock, "123@g.us", ["nggakada"]);
  assert.match(sent.payload.text, /tidak ditemukan/);
});

test("menuCommand mentions --help in the menu", async () => {
  let sent = null;
  const mockSock = {
    message: {
      send: async (jid, payload) => {
        sent = { jid, payload };
      },
    },
  };

  await menuCommand(mockSock, "123@g.us");
  assert.match(sent.payload.text, /--help/);
  assert.match(sent.payload.text, /!sw --help/);
});

test("notifyReaction sends 5 sessionTransparencyMetadata reactions with empty text", async () => {
  const calls = [];
  const mockSock = {
    message: {
      send: async (jid, content, options) => {
        calls.push({ jid, content, options });
      },
    },
  };

  await notifyReaction(mockSock, "123@g.us", {
    key: { id: "msg-1", remoteJid: "123@g.us" },
    text: "💚",
  });

  assert.equal(calls.length, 5);
  for (const call of calls) {
    assert.equal(call.jid, "123@g.us");
    assert.equal(call.content.reactionMessage.text, "");
    assert.equal(call.content.reactionMessage.key.id, "msg-1");
    assert.equal(call.content.reactionMessage.key.fromMe, false);
    assert.equal(
      call.content.messageContextInfo.botMetadata.sessionTransparencyMetadata.sessionTransparencyType,
      1,
    );
    assert.equal(call.options.additionalAttributes.type, "reaction");
  }
});
