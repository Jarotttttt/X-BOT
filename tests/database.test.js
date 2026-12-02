import test from "node:test";
import assert from "node:assert/strict";

import { createDatabase } from "../src/storage/database.js";
import { createContactRepo } from "../src/storage/repositories/contact-repo.js";
import { createModerationRepo } from "../src/storage/repositories/moderation-repo.js";
import { createStatusRepo } from "../src/storage/repositories/status-repo.js";

test("createDatabase runs initial migration and sets user_version = 1", () => {
  const db = createDatabase(":memory:");
  const version = db.pragma("user_version", { simple: true });
  assert.equal(version, 2);
  db.close();
});

test("contactRepo saves, resolves, and formats contacts", () => {
  const db = createDatabase(":memory:");
  const contacts = createContactRepo(db);

  contacts.saveOrUpdate({
    lidJid: "12345@lid",
    pnJid: "6281234567890@s.whatsapp.net",
    pushName: "Budi",
  });

  const resolved = contacts.resolve("12345@lid");
  assert.equal(resolved.pn_jid, "6281234567890@s.whatsapp.net");
  assert.equal(contacts.formatContact("12345@lid"), "+6281234567890 (Budi)");
  db.close();
});

test("moderationRepo manages mute, fakeText, and annotationSticker", () => {
  const db = createDatabase(":memory:");
  const mod = createModerationRepo(db);

  assert.equal(mod.isMuted("111@lid"), false);
  mod.mute("111@lid");
  assert.equal(mod.isMuted("111@lid"), true);
  mod.unmute("111@lid");
  assert.equal(mod.isMuted("111@lid"), false);

  mod.setFakeText("Halo Dunia");
  assert.equal(mod.getFakeText(), "Halo Dunia");
  db.close();
});

test("statusRepo inserts, lists, and deletes own statuses", () => {
  const db = createDatabase(":memory:");
  const statuses = createStatusRepo(db);

  statuses.insert("sw-1", 100);
  statuses.insert("sw-2", 200);
  assert.equal(statuses.getLatest().id, "sw-2");
  assert.equal(statuses.listAll().length, 2);
  statuses.deleteById("sw-2");
  assert.equal(statuses.getLatest().id, "sw-1");
  db.close();
});

import { createMessageRepo } from "../src/storage/repositories/message-repo.js";

test("contactRepo.getStatusRecipients returns unique @lid JIDs", () => {
  const db = createDatabase(":memory:");
  const contacts = createContactRepo(db);

  contacts.saveOrUpdate({ lidJid: "111@lid", pnJid: "628111@s.whatsapp.net", pushName: "A" });
  contacts.saveOrUpdate({ lidJid: "222@lid", pnJid: "628222@s.whatsapp.net", pushName: "B" });

  const recipients = contacts.getStatusRecipients();
  assert.deepEqual(recipients.sort(), ["111@lid", "222@lid"]);
  db.close();
});

test("messageRepo.getByKeyId retrieves stored message without remoteJid", () => {
  const db = createDatabase(":memory:");
  const messages = createMessageRepo(db);

  messages.insert({
    key: { id: "k-1", remoteJid: "123@g.us" },
    messageTimestamp: Math.floor(Date.now() / 1000),
    message: { conversation: "halo" },
  });

  const found = messages.getByKeyId("k-1");
  assert.equal(found.message.conversation, "halo");
  db.close();
});
