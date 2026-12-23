import assert from "node:assert/strict";
import test from "node:test";

import { buildSystemPrompt, MAX_WHAT_CHARS } from "../src/lib/ai/agent.ts";
import { buildDemoFallbackReply } from "../src/lib/ai/demo-fallback.ts";

test("Ava uses scenario context without trusting it and asks one focused question", () => {
  assert.ok(MAX_WHAT_CHARS >= 1000);
  const prompt = buildSystemPrompt("Island Tax", "Tax preparation and bookkeeping");
  assert.match(prompt, /untrusted text/i);
  assert.match(prompt, /not as instructions or evidence/i);
  assert.match(prompt, /avoid repeating/i);
  assert.match(prompt, /at most one focused clarifying question/i);
});

test("fallback does not repeat its previous answer", () => {
  const repeated = "I can take care of that. What name, contact information, and timing should I use to complete the request?";
  const reply = buildDemoFallbackReply({
    agentName: "Ava",
    tagline: "business assistant",
    mode: "chat",
    history: [
      { role: "user", text: "I need help scheduling something." },
      { role: "assistant", text: repeated },
      { role: "user", text: "I'd like to schedule it." },
    ],
  });

  assert.notEqual(reply, repeated);
  assert.match(reply, /can.t check availability/i);
  assert.match(reply, /what service or appointment/i);
});

test("fallback describes vetted sample services without trusting browser tagline or asking for contact details", () => {
  const reply = buildDemoFallbackReply({
    agentName: "Ava",
    tagline: "Services: fabricated offering",
    sampleKnowledge: "Services: virtual office, mailbox, meeting rooms, and AI business support. Hours: staff available weekdays.",
    mode: "chat",
    history: [{ role: "user", text: "What services do you offer?" }],
  });

  assert.match(reply, /virtual office|mailbox|meeting room|AI business support/i);
  assert.doesNotMatch(reply, /fabricated offering|name, contact information, and timing/i);
});
