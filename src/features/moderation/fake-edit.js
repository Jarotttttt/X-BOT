import { delay, toUserJid } from "zapo-js";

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

    await delay(500);

    const creds = sock.getCredentials?.();
    const addrMode = temp?.ack?.addressingMode;
    const meParticipant =
      addrMode === "pn"
        ? creds?.meJid
          ? toUserJid(creds.meJid)
          : undefined
        : creds?.meLid
          ? toUserJid(creds.meLid)
          : creds?.meJid
            ? toUserJid(creds.meJid)
            : undefined;

    const targetTemp = {
      remoteJid: jid,
      id: tempId,
      fromMe: true,
      ...(meParticipant ? { participant: meParticipant } : {}),
    };
    const targetEdit = {
      remoteJid: jid,
      id: tempId2,
      fromMe: true,
      ...(meParticipant ? { participant: meParticipant } : {}),
    };
    const groupStatusMetaNodes = [
      { tag: "meta", attrs: { is_group_status: "true", origin: "group_status" } },
    ];

    await Promise.allSettled([
      sock.message.send(
        jid,
        {
          type: "revoke",
          target: targetTemp,
        },
        { customNodes: groupStatusMetaNodes },
      ),
      sock.message.send(
        jid,
        {
          groupStatusMessageV2: {
            message: {
              protocolMessage: {
                type: 0,
                key: targetTemp,
              },
            },
          },
        },
        { customNodes: groupStatusMetaNodes },
      ),
      sock.message.send(jid, {
        type: "revoke",
        target: targetEdit,
      }),
    ]);
  } catch (err) {
    console.error("[fakemsg] gagal:", err?.message || err);
  } finally {
    activeEdits.delete(operationKey);
  }
}
