import { deserializeMessage, serializeMessage } from "../../shared/utils.js";

export function createModerationRepo(db) {
  const stmts = {
    isMuted: db.prepare(`SELECT jid FROM muted WHERE jid = :jid`),
    mute: db.prepare(`INSERT OR IGNORE INTO muted (jid) VALUES (:jid)`),
    unmute: db.prepare(`DELETE FROM muted WHERE jid = :jid`),
    listMuted: db.prepare(`SELECT jid, updated_at FROM muted ORDER BY updated_at DESC`),
    getFakeText: db.prepare(`SELECT text FROM fake_text WHERE id = 1`),
    setFakeText: db.prepare(`
      INSERT INTO fake_text (id, text) VALUES (1, :text)
      ON CONFLICT(id) DO UPDATE SET text = excluded.text
    `),
    getSticker: db.prepare(`SELECT raw FROM annotation_sticker WHERE id = 1`),
    setSticker: db.prepare(`
      INSERT INTO annotation_sticker (id, raw) VALUES (1, :raw)
      ON CONFLICT(id) DO UPDATE SET raw = excluded.raw
    `),
  };

  return {
    isMuted(jid) {
      return Boolean(stmts.isMuted.get({ jid }));
    },
    mute(jid) {
      stmts.mute.run({ jid });
    },
    unmute(jid) {
      stmts.unmute.run({ jid });
    },
    listMuted() {
      return stmts.listMuted.all();
    },
    getFakeText() {
      return stmts.getFakeText.get()?.text ?? null;
    },
    setFakeText(text) {
      stmts.setFakeText.run({ text });
    },
    getAnnotationSticker() {
      const row = stmts.getSticker.get();
      return row?.raw ? deserializeMessage(row.raw) : null;
    },
    setAnnotationSticker(stickerMessage) {
      const raw = serializeMessage(stickerMessage);
      if (raw) stmts.setSticker.run({ raw });
    },
  };
}
