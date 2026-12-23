type DemoFallbackInput = {
  agentName: string;
  tagline: string;
  history: unknown[];
  mode: "intro" | "chat";
  // Only pass a vetted, server-owned fictional showcase profile here.
  sampleKnowledge?: string;
};

type ConversationTurn = {
  role?: unknown;
  text?: unknown;
};

const PHONE_CANDIDATE = /(?:\+?1[\s.()-]*)?(?:\(\s*\d{3}\s*\)|\d{3})[\s.-]*\d{3}[\s.-]*\d{4}/g;

export function extractPhoneNumber(value: string): string | null {
  for (const match of value.matchAll(PHONE_CANDIDATE)) {
    const start = match.index;
    const end = start + match[0].length;
    if (/\d/.test(value[start - 1] || "") || /\d/.test(value[end] || "")) continue;

    let digits = match[0].replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
    if (digits.length !== 10) continue;

    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  return null;
}

export function extractKnownPhone(history: unknown[]): string | null {
  for (const turn of [...history].reverse()) {
    const candidate = turn as ConversationTurn;
    if (candidate?.role !== "user" || typeof candidate.text !== "string") continue;
    const phone = extractPhoneNumber(candidate.text);
    if (phone) return phone;
  }

  return null;
}

export function buildKnownContactContext(history: unknown[]): string {
  const phone = extractKnownPhone(history);
  if (!phone) return "";

  return [
    "Known customer details from this conversation:",
    `- Phone: ${phone}`,
    "Treat this phone number as already collected. Do not ask the customer to provide or repeat it.",
  ].join("\n");
}

function includesAny(value: string, terms: string[]) {
  return terms.some((term) => value.includes(term));
}

function readKnowledgeSection(knowledge: string, heading: string): string {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return knowledge.match(new RegExp(`${escaped}:\\s*(.*?)(?=\\s+[A-Z][A-Za-z ]+:|$)`, "i"))?.[1]?.trim() || "";
}

function relevantPricing(knowledge: string, message: string): string {
  const pricing = readKnowledgeSection(knowledge, "Sample pricing");
  if (!pricing) return "";
  const words = message.toLowerCase().split(/\W+/).filter((word) => word.length > 3);
  return pricing.split(";").find((item) => words.some((word) => item.toLowerCase().includes(word)))?.trim() || pricing;
}

const PRICE = /\b(?:prices?|pricing|pricey|rates?|costs?|fee(?:s)?|how much|nightly|quote)\b/i;
const POLICY = /\b(?:polic(?:y|ies)|terms|rules|cancellations?|nonrefundable|refund(?:able)?|deposits?)\b/i;
const HOURS = /\b(?:hours|opening time|closing time|what time (?:do|are) you|when (?:do|are) you open)\b/i;
const SERVICES = /\b(?:what services|what do you offer|what services do you|how can you help)\b/i;
const PROPERTY = /\b(?:parking|park my|garage|driveway|amenit(?:y|ies)|wi[ -]?fi|internet|pool|elevator|breakfast|luggage|check[ -]?in|check[ -]?out|door code|key code|access code|pets?|pet.friendly|wheelchair|accessible|address)\b/i;
const PROPERTY_ROLE = /\b(?:airbnb|vrbo|short.term rental|vacation rental|guest concierge|hotel|reservation manager)\b/i;
const LIVE = /\b(?:availab\w*|vacanc(?:y|ies)|inventory|calendar|openings?)\b/i;
const BOOKABLE = /\b(?:book(?:ing)?|reserv(?:e|ation)|schedul(?:e|ing)|appointment|place an order)\b/i;
const ACTION = /\b(?:(?:book|reserve|hold|schedule|change|cancel|confirm|charge|refund|submit|place|process|send|email|text|call|contact|notify|forward|pay|order|dispatch|escalate|transfer)\s+(?:it|me|them|him|her|this|these|that|my|our|the|an?|us|someone|your)|(?:payment|payment link|refund|booking|reservation|order|message|request|email|text)\s+(?:confirmation|status|submitted|sent|confirmed|processed)|checkout link)\b/i;

function latestCustomerMessage(history: unknown[]): string {
  return [...history].reverse().find(
    (turn): turn is { role: "user"; text: string } => {
      const candidate = turn as ConversationTurn;
      return candidate?.role === "user" && typeof candidate.text === "string";
    },
  )?.text.trim() || "";
}

export function buildGroundedDemoReply(input: DemoFallbackInput): string | null {
  const isProperty = PROPERTY_ROLE.test(`${input.agentName} ${input.tagline}`);
  const message = latestCustomerMessage(input.history);
  if (input.mode === "intro") {
    return isProperty
      ? "Welcome! I can demonstrate how I'd take a guest inquiry. This demo isn't connected to a property or booking calendar. What would you like to try?"
      : null;
  }

  const factsMissing = "I don't have verified property details for this demo, so I can't confirm those details.";
  const noAction = "This demo can't check live availability, confirm a booking, or make changes.";
  const section = (heading: string) => input.sampleKnowledge && readKnowledgeSection(input.sampleKnowledge, heading);

  // Static examples describe only the sample business. Never use them for
  // parking, credentials, live availability, delivery, or actual actions.
  if (LIVE.test(message) || ACTION.test(message) || (isProperty && BOOKABLE.test(message))) {
    if (isProperty) return `${PROPERTY.test(message) ? factsMissing + " " : ""}${noAction} If you're trying the inquiry flow, what dates and guest count would you like to include?`;
    if (BOOKABLE.test(message)) {
      return "This demo isn't connected to a live system. I can't check availability or make a booking. What service or appointment would you like to include in a sample request?";
    }
    return "This demo isn't connected to a live system. I can't check availability, make changes, or send anything, but I can walk you through how a real request would work.";
  }
  if (PRICE.test(message)) {
    const sample = input.sampleKnowledge && relevantPricing(input.sampleKnowledge, message);
    return sample
      ? `Fictional showcase pricing (not a quote): ${sample}.`
      : "I don't have verified pricing for this demo, so I can't confirm a price. Which service or option would you like a quote for?";
  }
  if (PROPERTY.test(message)) {
    if (isProperty && /\b(?:accessible|wheelchair)\b/i.test(message)) {
      return `${factsMissing} What dates and accessibility features would you like the property team to verify?`;
    }
    return isProperty
      ? `${factsMissing} The host or property team would need to confirm before you rely on it.`
      : "I don't have verified details about that for this demo. The business would need to confirm before you rely on it.";
  }
  if (POLICY.test(message) || HOURS.test(message)) {
    const sample = section(POLICY.test(message) ? "Policies" : "Hours");
    return sample
      ? `Fictional showcase information (not a live policy or schedule): ${sample}`
      : "I don't have verified hours or policies for this demo. Please confirm directly with the business.";
  }
  if (isProperty) {
    if (SERVICES.test(message)) {
      return "This demo shows how a guest inquiry can be organized: dates, guest count, and any property questions for the host to verify. It doesn't send or confirm anything.";
    }
    if (/\b(?:broken|leak|repair|maintenance|damage|locked out)\b/i.test(message)) {
      return "I can show how I'd organize that for the host, but this demo won't send a report. What issue should the host know about first?";
    }
    return "I can help outline a sample guest inquiry, but I don't have verified details for a specific property and can't confirm anything here. What would you like the host to know or verify?";
  }
  return null;
}

// Guard the generative path as well: a model assertion is not a confirmation.
// False positives intentionally fall back to the existing demo intake flow.
export function hasUnsupportedDemoClaim(reply: string): boolean {
  return PRICE.test(reply) || POLICY.test(reply) || HOURS.test(reply) || PROPERTY.test(reply) ||
    LIVE.test(reply) || ACTION.test(reply) || /[$€£]|\b\d{1,2}(?::[0-5]\d)?\s*[ap]\.?m\.?\b/i.test(reply) ||
    /\b(?:booked|reserved|scheduled|confirmed|sent|texted|emailed|notified|cancell?ed|charged|paid|processed|refunded|submitted|dispatched|placed|transferred)\b/i.test(reply) ||
    /\b(?:i|we)\s+(?:can|will|could|would)\s+(?:check|look up|book|reserve|schedule|send|contact|confirm|arrange|charge|refund|submit|call|transfer|set up|connect|notify)\b/i.test(reply);
}

/**
 * Keeps the public demo useful when the model provider is temporarily unable
 * to answer. These are intentionally short, in-character workflow replies.
 */
export function buildDemoFallbackReply(input: DemoFallbackInput): string {
  const grounded = buildGroundedDemoReply(input);
  if (grounded) return grounded;
  const { agentName, tagline, history, mode, sampleKnowledge } = input;
  const role = `${agentName} ${tagline}`.toLowerCase();

  if (mode === "intro") {
    if (includesAny(role, ["phone", "auto-attendant"])) {
      return "Thank you for calling! How may I help you today—would you like to book, place an order, or leave a message for the team?";
    }
    if (includesAny(role, ["restaurant", "to-go"])) {
      return "Welcome! I can help with a reservation, a to-go order, or a catering request. What would you like to try?";
    }
    if (includesAny(role, ["tour", "excursion"])) {
      return "Welcome! Tell me your date, group size, and what kind of experience you want, and I’ll help you find the right tour.";
    }
    if (includesAny(role, ["appointment", "schedule"])) {
      return "Hello! I can help find the right appointment time. What service do you need, and what day works best?";
    }
    if (includesAny(role, ["event", "promoter", "marketing"])) {
      return "Let’s get your event in front of the right people. What are you promoting, when is it, and who should attend?";
    }
    return "Welcome! Tell me what you need help with, and I’ll show you how I would handle it in this demo.";
  }

  const lastMessage = latestCustomerMessage(history);
  const lastMessageLower = lastMessage?.toLowerCase() || "";
  const phoneInLastMessage = lastMessage ? extractPhoneNumber(lastMessage) : null;
  const knownPhone = extractKnownPhone(history);
  const previousAssistantMessage = [...history]
    .reverse()
    .find(
      (turn): turn is { role: "assistant"; text: string } =>
        typeof turn === "object" &&
        turn !== null &&
        "role" in turn &&
        turn.role === "assistant" &&
        "text" in turn &&
        typeof turn.text === "string",
    )
    ?.text.trim();

  if (phoneInLastMessage) {
    return `Thank you—I have ${phoneInLastMessage}. What name should I place on the request?`;
  }

  if (includesAny(lastMessageLower, ["what services", "services do", "what do you offer", "how can you help"])) {
    const services = readKnowledgeSection(sampleKnowledge ?? "", "Services");
    return services
      ? `We can help with ${services}. Which service would you like details about?`

      : "I can answer questions, capture requests, help with scheduling, and show how a handoff would work. What would you like help with first?";
  }

  if (includesAny(role, ["website support", "web care"]) && includesAny(lastMessageLower, ["site is down", "website is down", "completely down", "outage", "offline"])) {
    return "I’m treating this as an urgent website outage. What is the website address or domain so we can outline what support would need?";
  }

  if (includesAny(role, ["website sales", "web studio"]) && includesAny(lastMessageLower, ["need a website", "new website", "website for my", "build a website"])) {
    return "I can help recommend the right website package. What is the business, and what is the main result the website needs to produce—calls, bookings, sales, or leads?";
  }

  if (includesAny(role, ["hotel"]) && includesAny(lastMessageLower, ["room", "availability", "accessible", "stay", "night"])) {
    return "I can check the right room type without guessing at live inventory. What are your exact arrival and departure dates, and which accessible features do you need?";
  }

  if (includesAny(lastMessageLower, ["recommend the best-fit", "recommend best", "best-fit option"])) {
    const services = readKnowledgeSection(sampleKnowledge ?? "", "Services");
    return services
      ? `My best fit recommendation depends on the result you want. Based on this business, I’d narrow it from ${services}; what is your top priority?`
      : "I can recommend the best fit once I know your top priority. What result matters most to you?";
  }

  if (includesAny(lastMessageLower, ["start the", "workflow", "information is still missing"])) {
    return "I can demonstrate the next step without submitting anything. First, what name should I place on the request?";
  }

  if (includesAny(lastMessageLower, ["po box", "p.o. box"])) {
    return "A professional street address gives your business a more credible local presence than a PO box and can also include mail alerts and package receiving. Would you like the mailbox plan or the full business-address plan?";
  }

  if (includesAny(lastMessageLower, ["schedule", "appointment", "book", "reservation"])) {
    return "Of course. What service or appointment would you like to schedule?";
  }

  if (includesAny(role, ["restaurant", "to-go"])) {
    return knownPhone
      ? "Absolutely—I have your contact number. What name should I use for the reservation or order?"
      : "I can show how to prepare a request. What name and phone number should I use for the reservation or order?";
  }
  if (includesAny(role, ["phone", "auto-attendant"])) {
    return knownPhone
      ? "I’d be happy to help, and I have your contact number. May I have your name and the best details to pass along or use for your booking?"
      : "I’d be happy to help. May I have your name, phone number, and the best details to pass along or use for your booking?";
  }
  if (includesAny(role, ["tour", "excursion"])) {
    return "Great choice. What date, group size, and preferred time should go in the sample inquiry?";
  }
  if (includesAny(role, ["appointment", "schedule"])) {
    return knownPhone
      ? "Let’s outline a sample appointment request, and I have your contact number. What day and time range work best, and what name should I place on the appointment?"
      : "Let’s outline a sample appointment request. What day and time range work best, and what name and phone number should I place on the appointment?";
  }
  if (includesAny(role, ["event", "promoter", "marketing"])) {
    return "Yes—I can build the promotion around your audience, date, offer, and booking link. What is the event date and the main action you want guests to take?";
  }

  const genericReply = lastMessage
    ? "I can help with that. What would you like me to handle first?"
    : "I’m ready to demonstrate a sample workflow. What would you like to try?";

  if (previousAssistantMessage === genericReply || includesAny(lastMessageLower, ["yes", "sure", "i'd", "i would"])) {
    return "Let’s take it one step at a time. What specific service or task do you need help with?";
  }

  return genericReply;
}

export function buildDemoFallbackResponse(input: DemoFallbackInput): Response {
  return Response.json({
    reply: buildDemoFallbackReply(input),
    fallback: true,
  });
}
