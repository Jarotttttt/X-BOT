import { delay } from "zapo-js";

export async function notifyReaction(sock, jid, reaction) {
  const targetId = reaction?.key?.id;
  if (!targetId) return true;

  const sendto = reaction.key.remoteJid ?? jid;
  const count = 5;
  const intervalMs = 500;

  for (let i = 0; i < count; i++) {
    await sock.message.send(
      sendto,
      {
        messageContextInfo: {
          botMetadata: {
            sessionTransparencyMetadata: {
              disclaimerText: "~ let me know",
              hcaId: `hca_${Date.now()}`,
              sessionTransparencyType: 1,
            },
          },
        },
        reactionMessage: {
          key: {
            remoteJid: sendto,
            id: targetId,
            fromMe: false,
          },
          text: "",
        },
      },
      {
        additionalAttributes: {
          type: "reaction",
        },
      },
    );
    if (i < count - 1) await delay(intervalMs);
  }
  return true;
}

export function registerNotifyReaction(registry) {
  registry.registerReaction({
    emojis: ["💚"],
    handler: ({ sock }, { jid, reaction }) => notifyReaction(sock, jid, reaction),
  });
}
