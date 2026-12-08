import Anthropic from "@anthropic-ai/sdk";
import {
  DEMO_MODEL,
  TRIAL_MESSAGE_LIMIT,
  MAX_MESSAGE_CHARS,
  MAX_COMPANY_CHARS,
  MAX_WHAT_CHARS,
  MAX_AGENT_FIELD_CHARS,
  buildSystemPrompt,
  buildAgentDemoPrompt,
  normalizeDemoHistory,
  type ChatTurn,
} from "@/lib/ai/agent";
import {
  buildDemoFallbackResponse,
  buildGroundedDemoReply,
  hasUnsupportedDemoClaim,
  buildKnownContactContext,
} from "@/lib/ai/demo-fallback";

import { SHOWCASE_PROFILES } from "@/lib/ai/showcase-profiles";

export const runtime = "nodejs";

type Body = {
  // "Build your agent" demo (/ai-assistant):
  company?: string;
  whatTheyDo?: string;
  // Specific AI Studio agent demo (/ai-studio):
  agent?: { name?: string; tagline?: string; description?: string };
  history?: ChatTurn[];
  mode?: "intro" | "chat";
};

function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = await request.json();
  } catch {
    return bad("Invalid request.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return bad("Invalid request.");

  const history = normalizeDemoHistory(Array.isArray(body.history) ? body.history : []);
  const isIntro = body.mode === "intro";

  // Two flavors of demo: a specific AI Studio agent (role-play), or the
  // "build your own assistant" flow keyed to the visitor's business.
  const clip = (v: unknown, n: number) => typeof v === "string" ? v.trim().slice(0, n) : "";
  let system: string;
  let introInstruction: string;
  let sampleKnowledge: string | undefined;
  const agentName = clip(body.agent?.name || body.company || "AI Assistant", MAX_COMPANY_CHARS);
  const tagline = clip(body.agent?.tagline || body.whatTheyDo, MAX_AGENT_FIELD_CHARS);

  if (body.agent && body.agent.name) {
    const name = clip(body.agent.name, MAX_COMPANY_CHARS);
    const tagline = clip(body.agent.tagline, MAX_AGENT_FIELD_CHARS);
    const description = clip(body.agent.description, MAX_AGENT_FIELD_CHARS);
    system = buildAgentDemoPrompt(name, tagline, description);
    introInstruction =
      "A prospective customer just opened your live demo. Greet them in character and briefly introduce a sample workflow in 2 short sentences, then invite them to try it.";
  } else {
    const company = clip(body.company, MAX_COMPANY_CHARS);
    const whatTheyDo = clip(body.whatTheyDo, MAX_WHAT_CHARS);
    if (!company || !whatTheyDo) return bad("Tell us your company name and what you do first.");
    // The current showcase UI sends this pair as raw text. Match the complete
    // shipped pair and consume the canonical server copy, not the POST values.
    const profile = SHOWCASE_PROFILES.find(
      (item) => item.company === body.company && item.knowledge === body.whatTheyDo,
    );
    sampleKnowledge = profile?.knowledge;
    system = buildSystemPrompt(company, profile?.label ?? whatTheyDo);
    introInstruction =
      "A visitor just opened the chat on your website. In 2 short sentences, greet them warmly as the assistant, show you understand what the business does, and invite them to ask a question.";
  }

  const knownContactContext = buildKnownContactContext(history);
  if (knownContactContext) system = `${system}\n\n${knownContactContext}`;

  // Enforce the free-trial cap (count the customer's own messages).
  const customerTurns = history.filter((m) => m.role === "user").length;
  if (!isIntro && customerTurns > TRIAL_MESSAGE_LIMIT) {
    return Response.json({ limitReached: true });
  }

  const fallbackInput = { agentName, tagline, history, mode: isIntro ? "intro" : "chat", sampleKnowledge } as const;

  // Build the conversation for Claude, clamping length/size for cost + safety.
  const turns = history
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
    .slice(-2 * TRIAL_MESSAGE_LIMIT)
    .map((m) => ({
      role: m.role,
      content: m.text.slice(0, MAX_MESSAGE_CHARS),
    }));

  // On intro, seed a single instruction so the agent opens the conversation.
  const messages =
    isIntro && turns.length === 0
      ? [{ role: "user" as const, content: introInstruction }]
      : turns;

  if (messages.length === 0) return bad("Nothing to respond to.");
  if (messages[0].role !== "user") return bad("Conversation must start with a customer message.");

  const grounded = buildGroundedDemoReply(fallbackInput);
  if (grounded) return Response.json({ reply: grounded });
  if (!process.env.ANTHROPIC_API_KEY) return buildDemoFallbackResponse(fallbackInput);

  const client = new Anthropic();

  try {
    const response = await client.messages.create({
      model: DEMO_MODEL,
      max_tokens: 600,
      // Snappy, low-cost replies for a customer-facing FAQ bot.
      output_config: { effort: "low" },
      system,
      messages,
    });

    const reply = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    if (!reply || hasUnsupportedDemoClaim(reply)) return buildDemoFallbackResponse(fallbackInput);
    return Response.json({ reply });
  } catch (err) {
    console.error("[ai-demo] provider unavailable; serving local fallback", err instanceof Error ? err.name : "UnknownError");
    return buildDemoFallbackResponse(fallbackInput);
  }
}
