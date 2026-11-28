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
