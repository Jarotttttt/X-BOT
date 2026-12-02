import { delay, toUserJid } from "zapo-js";

const activeDeletes = new Set();

export async function silentDelete(sock, key) {
  const { jid, id: stanzaId } = key ?? {};
  if (!sock || !jid || !stanzaId) return;

  const operationKey = `${jid}:${stanzaId}`;
  if (activeDeletes.has(operationKey)) return;
  activeDeletes.add(operationKey);

  try {
    const temp = await sock.message.send(
      jid,
      {
        groupStatusMessageV2: {
          message: {
            extendedTextMessage: {
              text: "",
              contextInfo: { isGroupStatus: true },
            },
          },
        },
      },
      { additionalAttributes: { type: "text" } },
    );
    const tempId = temp?.id;
    if (!tempId) {
      console.warn("[dmsg] temp groupStatusMessageV2 returned no id");
      return;
    }

    const edit = await sock.message.send(
      jid,
      {
        protocolMessage: {
          key: { remoteJid: jid, fromMe: true, id: tempId },
          type: 14,
          editedMessage: {
            extendedTextMessage: {
              text: "\0",
              contextInfo: { isGroupStatus: false },
            },
          },
        },
      },
      { id: stanzaId },
    );
    const tempId2 = edit?.id;
    if (!tempId2) {
      console.warn("[dmsg] edit returned no id");
      return;
    }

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

    const results = await Promise.allSettled([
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

    for (const [idx, res] of results.entries()) {
      if (res.status === "rejected") {
        console.error(`[dmsg] revoke #${idx + 1} failed:`, res.reason?.message || res.reason);
      }
    }
  } catch (e) {
    console.error("[dmsg]", e?.message || e);
  } finally {
    activeDeletes.delete(operationKey);
  }
}
