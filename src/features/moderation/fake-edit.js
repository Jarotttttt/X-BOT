import { delay } from "zapo-js";

const FAKE_EDIT_TYPE = 14;
const activeEdits = new Set();

export async function fakeEdit(sock, options) {
  const { jid, id: stanzaId, text } = options ?? {};
  if (!sock || !jid || !stanzaId || !text) return;

  const operationKey = `${jid}:${stanzaId}`;
  if (activeEdits.has(operationKey)) return;
  activeEdits.add(operationKey);

  try {
    const temp = await sock.message.send(jid, {
      extendedTextMessage: {
        text: "",
        contextInfo: { isGroupStatus: true },
      },
    });
    const tempId = temp?.id;
    if (!tempId) return;

    const edit = await sock.message.send(
      jid,
      {
        protocolMessage: {
          key: { remoteJid: jid, fromMe: true, id: tempId },
          type: FAKE_EDIT_TYPE,
          editedMessage: {
            extendedTextMessage: {
              text,
              contextInfo: { isGroupStatus: false },
            },
          },
        },
      },
      { id: stanzaId },
    );
    const tempId2 = edit?.id;
    if (!tempId2) return;

    await delay(100);

    await Promise.allSettled([
      sock.message.send(jid, {
        type: "revoke",
        target: { remoteJid: jid, id: tempId, fromMe: true },
      }),
      sock.message.send(jid, {
        type: "revoke",
        target: { remoteJid: jid, id: tempId2, fromMe: true },
      }),
    ]);
  } catch (err) {
    console.error("[fakemsg] gagal:", err?.message || err);
  } finally {
    activeEdits.delete(operationKey);
  }
}
