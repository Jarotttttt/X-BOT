import test from "node:test";
import assert from "node:assert/strict";

import { createPluginRegistry } from "../src/core/plugin-registry.js";

test("pluginRegistry dispatches commands and aliases", async () => {
  const registry = createPluginRegistry();
  let calledWith = null;

  registry.registerCommand({
    name: "menu",
    aliases: ["help"],
    handler: (ctx, payload) => {
      calledWith = payload;
    },
  });

  const handled = await registry.dispatchCommand(
    {},
    { command: "help", args: ["a"], jid: "123@s.whatsapp.net", event: {} },
  );
  assert.equal(handled, true);
  assert.equal(calledWith.command, "help");
  assert.deepEqual(calledWith.args, ["a"]);
});

test("pluginRegistry enforces groupOnly on commands", async () => {
  const registry = createPluginRegistry();
  let called = false;

  registry.registerCommand({
    name: "addai",
    groupOnly: true,
    handler: () => {
      called = true;
    },
  });

  const dmResult = await registry.dispatchCommand(
    {},
    { command: "addai", args: [], jid: "123@s.whatsapp.net", event: {} },
  );
  assert.equal(dmResult, false);
  assert.equal(called, false);
});

test("pluginRegistry intercepts --help and does not run the handler", async () => {
  const registry = createPluginRegistry();
  let called = false;
  let sent = null;
  const mockSock = {
    message: {
      send: async (jid, payload) => {
        sent = { jid, payload };
      },
    },
  };

  registry.registerCommand({
    name: "swspam",
    aliases: ["spamsw"],
    help: "🚀 *!swspam*\n\nCara pakai:\n• `!swspam 10 Halo {n}`",
    handler: () => {
      called = true;
    },
  });

  for (const helpArg of ["--help", "-h", "help"]) {
    called = false;
    sent = null;
    const handled = await registry.dispatchCommand(
      { sock: mockSock },
      { command: "swspam", args: [helpArg], jid: "123@g.us", event: {} },
    );
    assert.equal(handled, true);
    assert.equal(called, false);
    assert.equal(sent.jid, "123@g.us");
    assert.match(sent.payload.text, /!swspam/);
  }

  // Perintah normal tetap jalan.
  const handled = await registry.dispatchCommand(
    { sock: mockSock },
    { command: "swspam", args: ["10"], jid: "123@g.us", event: {} },
  );
  assert.equal(handled, true);
  assert.equal(called, true);
});

test("pluginRegistry shows help for groupOnly commands even in DM", async () => {
  const registry = createPluginRegistry();
  let called = false;
  let sent = null;
  const mockSock = {
    message: {
      send: async (jid, payload) => {
        sent = { jid, payload };
      },
    },
  };

  registry.registerCommand({
    name: "addai",
    groupOnly: true,
    help: "🤖 *!addai*\n\nCara pakai:\n• `!addai`",
    handler: () => {
      called = true;
    },
  });

  const handled = await registry.dispatchCommand(
    { sock: mockSock },
    { command: "addai", args: ["--help"], jid: "123@s.whatsapp.net", event: {} },
  );
  assert.equal(handled, true);
  assert.equal(called, false);
  assert.match(sent.payload.text, /!addai/);
});

test("pluginRegistry deduplicates identical reactions within TTL", async () => {
  const registry = createPluginRegistry();
  let count = 0;

  registry.registerReaction({
    emojis: ["👾"],
    handler: () => {
      count += 1;
      return true;
    },
  });

  const reaction = { key: { id: "msg-1" }, text: "👾" };
  await registry.dispatchReaction({}, "123@g.us", reaction);
  await registry.dispatchReaction({}, "123@g.us", reaction);

  assert.equal(count, 1);
});
