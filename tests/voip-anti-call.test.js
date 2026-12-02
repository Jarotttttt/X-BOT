import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  isCallerRateLimited,
  isCallerWhitelisted,
  bindVoipEvents,
  CALL_COOLDOWN_MS,
  callerCooldowns,
} from "../src/features/voip/anti-call.js";

test("isCallerRateLimited allows first call and throttles immediate subsequent calls", () => {
  callerCooldowns.clear();
  const peer = "628123456789@s.whatsapp.net";
  const t0 = 1000000;

  // First call should not be limited
  assert.equal(isCallerRateLimited(peer, t0), false);

  // Call after 3 seconds should be throttled
  assert.equal(isCallerRateLimited(peer, t0 + 3000), true);

  // Call after cooldown expires should be allowed
  assert.equal(isCallerRateLimited(peer, t0 + CALL_COOLDOWN_MS + 100), false);
});

test("isCallerWhitelisted matches direct PN JID, peerJidAlt, and LID resolved via contactRepo", () => {
  assert.equal(isCallerWhitelisted({ peerJid: "6283189269403@s.whatsapp.net" }), true);
  assert.equal(
    isCallerWhitelisted({ peerJid: "12345@lid", peerJidAlt: "6283189269403:0@s.whatsapp.net" }),
    true,
  );
  assert.equal(
    isCallerWhitelisted(
      { peerJid: "12345@lid" },
      { resolve: () => ({ lidJid: "12345@lid", pnJid: "6283189269403@s.whatsapp.net" }) },
    ),
    true,
  );
  assert.equal(isCallerWhitelisted({ peerJid: "628999999999@s.whatsapp.net" }), false);
});

test("bindVoipEvents ignores incoming calls from whitelisted numbers", async () => {
  const sock = new EventEmitter();
  const actions = [];
  sock.voip = {
    acceptCall: async (id) => actions.push(["accept", id]),
    rejectCall: async (id) => actions.push(["reject", id]),
    loadAudio: async (id) => actions.push(["loadAudio", id]),
    endCall: async (id) => actions.push(["end", id]),
  };

  bindVoipEvents(sock, {
    contactRepo: {
      saveOrUpdate: () => {},
      resolve: () => null,
      formatContact: (j) => j,
    },
  });

  sock.emit("voip_call_incoming", {
    callId: "call-wl-1",
    peerJid: "6283189269403@s.whatsapp.net",
    mediaType: "audio",
    stateData: { state: "incoming" },
  });

  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(actions, []);
});
