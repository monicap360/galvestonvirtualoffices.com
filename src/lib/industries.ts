// Vertical landing pages. Add a new object here to launch a new industry page
// at /industries/<slug> — no new code required.

export type Industry = {
  slug: string;
  name: string;        // plural, e.g. "Dental Practices"
  eyebrow: string;     // small label, e.g. "AI for Dental Practices"
  headline: string;
  subhead: string;
  pains: string[];     // "sound familiar?" problems
  outcomes: string[];  // what the AI delivers
  agentSlugs: string[]; // service slugs to feature (from the catalog)
  metaDescription: string;
};

export const INDUSTRIES: Industry[] = [
  {
    slug: "dental",
    name: "Dental Practices",
    eyebrow: "AI for Dental Practices",
    headline: "Stop losing patients to voicemail, no-shows, and missed recalls",
    subhead:
      "An AI front desk built for dental practices — it answers every call, books and confirms appointments, verifies insurance, and fills your schedule from recalls. Your team focuses on patients; the AI handles the phones and forms.",
    pains: [
      "Calls go to voicemail during procedures — and every missed call is a lost patient.",
      "No-shows and last-minute cancellations leave costly gaps in the schedule.",
      "Insurance verification eats hours of front-desk time every week.",
      "Overdue recalls pile up while the phone keeps ringing.",
    ],
    outcomes: [
      "Never miss a new-patient call — answered 24/7",
      "Fill cancellations automatically from your recall list",
      "Insurance verified before the visit",
      "Fewer no-shows with smart reminders",
      "More 5-star reviews from happy patients",
    ],
    agentSlugs: ["ai-dental-front-desk"],
    metaDescription:
      "AI front desk for dental practices: 24/7 call answering, appointment booking, insurance verification, recalls, and fewer no-shows.",
  },
  {
    slug: "hair-salons",
    name: "Hair Salons & Spas",
    eyebrow: "AI for Hair Salons",
    headline: "Keep every chair full — without the front desk chaos",
    subhead:
      "Answer calls while your stylists are with clients. With managed setup, you can capture appointment requests, follow up with past clients about openings, and ask for reviews.",
    pains: [
      "Stylists can't answer the phone mid-cut, so bookings slip away.",
      "Last-minute cancellations leave empty chairs and lost revenue.",
      "No-shows add up when reminders fall through the cracks.",
      "Rebooking and review requests never happen when it's busy.",
    ],
    outcomes: [
      "Answer calls after hours",
      "Capture appointment requests for your team",
      "Reach out to past clients about open slots",
      "Send review requests through a configured workflow",
    ],
    agentSlugs: ["ai-phone-attendant", "ai-schedule-filler", "ai-marketing-manager"],
    metaDescription:
      "Managed AI phone answering, appointment requests, and client follow-up for hair salons and spas.",
  },
  {
    slug: "home-services",
    name: "Home Services",
    eyebrow: "AI for Home Services",
    headline: "Win the job by answering first — every time",
    subhead:
      "For HVAC, plumbing, electrical, and contractors: capture calls and job details while you’re in the field. With managed setup, follow up by email to schedule estimates, while your team handles dispatch and emergencies.",
    pains: [
      "You miss calls on the job site — and 60–80% of missed calls never call back.",
      "Online leads sit for hours; the fastest responder wins the job.",
      "After-hours emergencies go to voicemail and to your competitors.",
      "No time to chase reviews that win the next customer.",
    ],
    outcomes: [
      "Answer calls and collect job details after hours",
      "Follow up with email inquiries to schedule estimates",
      "Send urgent requests to your team, not an automated dispatch",
      "Ask for reviews after completed work",
    ],
    agentSlugs: ["ai-phone-attendant", "ai-appointment-setter-email", "ai-marketing-manager"],
    metaDescription:
      "Managed AI phone answering and estimate scheduling for HVAC, plumbing, electrical, and other home-service businesses.",
  },
  {
    slug: "airbnb-hosts",
    name: "Airbnb Hosts & Vacation Rentals",
    eyebrow: "AI for Airbnb Hosts",
    headline: "Answer guest questions faster and keep your team in the loop",
    subhead:
      "Give your vacation rental a guest-support assistant that follows your property guide. Handle routine questions about check-in, parking, and house rules, and get the right details to your team when a guest needs a person.",
    pains: [
      "Guests ask the same check-in and parking questions while you're busy.",
      "Each property has different house rules, instructions, and contacts.",
      "A maintenance request can get lost between the host and the on-call team.",
      "Refunds, exceptions, and urgent issues need a person to make the call.",
    ],
    outcomes: [
      "Answer routine questions from your approved property guide",
      "Collect the property, issue, and callback details for your team",
      "Route urgent issues and exceptions to a human",
      "Keep confirmations, refunds, and rule exceptions under host control",
    ],
    agentSlugs: ["ai-airbnb-reservations"],
    metaDescription:
      "AI guest support for Airbnb hosts and vacation rental managers. Handle common rental questions and hand off guest issues to your team.",
  },
  {
    slug: "law-firms",
    name: "Law Firms",
    eyebrow: "AI for Law Firms",
    headline: "Turn every call into a booked consultation",
    subhead:
      "Capture new-client intake and consultation requests when your staff is unavailable. With managed setup, route urgent matters and conflict-screening details to your team without giving legal advice.",
    pains: [
      "Potential clients call after hours and reach voicemail.",
      "Intake and screening pull attorneys and staff away from billable work.",
      "Leads go cold before anyone follows up.",
      "Missed calls mean cases that walk to another firm.",
    ],
    outcomes: [
      "Answer and collect caller details after hours",
      "Help schedule consultations using your firm’s intake rules",
      "Route urgent matters and potential conflicts for staff review",
      "Follow up by email where configured",
    ],
    agentSlugs: ["ai-legal-intake", "ai-appointment-setter-email"],
    metaDescription:
      "Managed AI intake and consultation scheduling for law firms, with staff review for urgent matters and potential conflicts.",
  },
  {
    slug: "med-spas",
    name: "Med Spas & Aesthetics",
    eyebrow: "AI for Med Spas",
    headline: "Book more treatments while you focus on clients",
    subhead:
      "Capture calls and consultation requests while you focus on clients. With managed setup, follow up by email and support your marketing. Your clinical team still handles treatment, eligibility, and medical questions.",
    pains: [
      "Inquiries come in after hours and on social — and go unanswered.",
      "High-value consults are lost to slow follow-up.",
      "No-shows hurt when treatments are booked back-to-back.",
      "Keeping social and reviews active is a constant grind.",
    ],
    outcomes: [
      "Answer calls and collect consultation requests",
      "Follow up by email to schedule consultations",
      "Route treatment or medical questions to your staff",
      "Support social content and review requests",
    ],
    agentSlugs: ["ai-phone-attendant", "ai-appointment-setter-email", "ai-marketing-manager"],
    metaDescription:
      "Managed AI phone answering, consultation scheduling, and marketing for med spas and aesthetic clinics.",
  },
];

export function getIndustry(slug: string): Industry | undefined {
  return INDUSTRIES.find((i) => i.slug === slug);
}
