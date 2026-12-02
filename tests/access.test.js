import test from "node:test";
import assert from "node:assert/strict";

import { createDatabase } from "../src/storage/database.js";
import { createAccessRepo } from "../src/storage/repositories/access-repo.js";
import { createPluginRegistry } from "../src/core/plugin-registry.js";
import { createMessageRouter } from "../src/handlers/message-router.js";
import { aksesCommand } from "../src/features/commands/akses.js";

function setupEnv() {
  const db = createDatabase(":memory:");
  const access = createAccessRepo(db);
  const registry = createPluginRegistry();
  const called = [];

  registry.registerCommand({
    name: "menu",
    aliases: ["help"],
    handler: async ({ sock }, { jid }) => {
      called.push("menu");
      await sock.message.send(jid, { type: "text", text: "MENU" });
    },
  });

  registry.registerCommand({
    name: "akses",
    aliases: ["allow"],
    ownerOnly: true,
    handler: ({ sock, repos, registry: reg }, { jid, event, args }) =>
      aksesCommand(sock, jid, event, args, repos, reg),
  });

  const repos = {
    access,
    contacts: {
      resolve: (jid) =>
        jid === "999@lid"
          ? { lidJid: "999@lid", pnJid: "6281111111@s.whatsapp.net" }
          : null,
    },
    moderation: { isMuted: () => false },
  };
  const router = createMessageRouter({ registry, repos, cfg: {} });
  const sent = [];
  const sock = {
    getCredentials: () => ({ meJid: "6280000@s.whatsapp.net" }),
    message: {
      send: async (jid, payload) => {
        sent.push({ jid, payload });
      },
    },
  };

  return { db, access, router, sock, sent, called };
}

test("accessRepo manages per-scope and per-user permissions", () => {
  const db = createDatabase(":memory:");
  const access = createAccessRepo(db);

  assert.equal(access.isAllowed("123@g.us", "628111@s.whatsapp.net", "menu"), false);
  access.allow("123@g.us", "628111@s.whatsapp.net", "!MENU");
  assert.equal(access.isAllowed("123@g.us", "628111@s.whatsapp.net", "menu"), true);
  assert.equal(access.isAllowed("123@g.us", "628222@s.whatsapp.net", "menu"), false);

  assert.equal(access.deny("123@g.us", "628111@s.whatsapp.net", "menu"), true);
  assert.equal(access.isAllowed("123@g.us", "628111@s.whatsapp.net", "menu"), false);

  access.allow("123@g.us", "628111@s.whatsapp.net", "sa");
  access.allow("123@g.us", "628222@s.whatsapp.net", "sprem");
  assert.equal(access.clear("123@g.us", "628111@s.whatsapp.net"), 1);
  assert.equal(access.list("123@g.us").length, 1);
  assert.equal(access.clear("123@g.us"), 1);
  assert.equal(access.list("123@g.us").length, 0);
  db.close();
});

test("DM: owner picks features directly without tag/number", async () => {
  const { db, router, sock, sent, called } = setupEnv();
  const dmJid = "6285555555@s.whatsapp.net";

  await router.handleMessage(
    {
      key: { remoteJid: dmJid, fromMe: false, id: "m1" },
      message: { conversation: "!menu" },
    },
    sock,
  );
  assert.equal(called.length, 0);

  await router.handleMessage(
    {
      key: { remoteJid: dmJid, fromMe: true, id: "m2" },
      message: { conversation: "!akses add help" },
    },
    sock,
  );
  assert.match(sent.at(-1).payload.text, /Diizinkan: `!menu`/);

  await router.handleMessage(
    {
      key: { remoteJid: dmJid, fromMe: false, id: "m3" },
      message: { conversation: "!menu" },
    },
    sock,
  );
  assert.equal(called.length, 1);

  db.close();
});

test("Group: owner tags @user or uses phone number, and LID alias still matches", async () => {
  const { db, router, sock, sent, called } = setupEnv();
  const groupJid = "123@g.us";

  // Owner allows via phone number
  await router.handleMessage(
    {
      key: { remoteJid: groupJid, fromMe: true, id: "g1" },
      message: { conversation: "!akses add 6281111111 menu" },
    },
    sock,
  );
  assert.match(sent.at(-1).payload.extendedTextMessage.text, /Diizinkan untuk @6281111111: `!menu`/);
  assert.deepEqual(sent.at(-1).payload.extendedTextMessage.contextInfo.mentionedJid, [
    "6281111111@s.whatsapp.net",
  ]);

  // Target user sends !help from their LID -> resolved via contacts.resolve
  await router.handleMessage(
    {
      key: { remoteJid: groupJid, fromMe: false, participant: "999@lid", id: "g2" },
      message: { conversation: "!help" },
    },
    sock,
  );
  assert.equal(called.length, 1);

  // Another user in the same group is still blocked
  await router.handleMessage(
    {
      key: { remoteJid: groupJid, fromMe: false, participant: "6283333333@s.whatsapp.net", id: "g3" },
      message: { conversation: "!menu" },
    },
    sock,
  );
  assert.equal(called.length, 1);

  // Owner revokes via @mention
  await router.handleMessage(
    {
      key: { remoteJid: groupJid, fromMe: true, id: "g4" },
      message: {
        extendedTextMessage: {
          text: "!akses del @6281111111 menu",
          contextInfo: { mentionedJid: ["6281111111@s.whatsapp.net"] },
        },
      },
    },
    sock,
  );
  assert.match(sent.at(-1).payload.extendedTextMessage.text, /Dicabut untuk @6281111111: `!menu`/);

  await router.handleMessage(
    {
      key: { remoteJid: groupJid, fromMe: false, participant: "999@lid", id: "g5" },
      message: { conversation: "!menu" },
    },
    sock,
  );
  assert.equal(called.length, 1);

  db.close();
});
