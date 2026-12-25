export const residences = {
  "cruisers-getaway": { name: "Cruiser’s Getaway", maxGuests: 4 },
  "three-bedroom-residence": { name: "Three-bedroom downstairs residence", maxGuests: null },
} as const;

export type ResidenceSlug = keyof typeof residences;
export type HousingInquiry = "stay" | "host";

const hostOptions = {
  directory: "Directory listing",
  storefront: "Branded storefront",
  portfolio: "Multi-unit portfolio",
} as const;

export function housingResidence(value: unknown): ResidenceSlug | undefined {
  return typeof value === "string" && Object.hasOwn(residences, value)
    ? (value as ResidenceSlug)
    : undefined;
}

function exactDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : null;
}

export function housingNights(arrival: string, departure: string): number | null {
  const start = exactDate(arrival), end = exactDate(departure);
  return start === null || end === null || end <= start ? null : (end - start) / 86400000;
}

function read(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function positiveInteger(value: string, max: number): number | null {
  if (!/^\d{1,3}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= max ? n : null;
}

export function galvestonToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function housingContact(kind: HousingInquiry, form: FormData, today = galvestonToday()): FormData | null {
  if (form.get("website")) return null;
  const out = new FormData();
  for (const field of ["name", "email", "phone"]) out.set(field, read(form, field));
  const notes = read(form, "notes");
  if (notes.length > 1000) return null;
  let subject: string;
  let message: string;
  if (kind === "stay") {
    const slug = housingResidence(read(form, "residence"));
    if (!slug) return null;
    const residence = residences[slug];
    const arrival = read(form, "arrival"), departure = read(form, "departure");
    const nights = housingNights(arrival, departure);
    const guests = positiveInteger(read(form, "guests"), residence.maxGuests ?? 20);
    const pets = read(form, "pets");
    if (!nights || nights < 30 || arrival < today || !guests || !["none", "approval"].includes(pets)) return null;
    subject = `Furnished housing inquiry — ${residence.name}`;
    message = `Residence: ${residence.name}\nMove-in: ${arrival}\nMove-out: ${departure}\nLength: ${nights} nights\nGuests: ${guests}\nPets: ${pets === "approval" ? "Prior approval requested" : "None"}`;
  } else {
    const option = read(form, "hostOption");
    const propertyName = read(form, "propertyName"), location = read(form, "location");
    const units = positiveInteger(read(form, "units"), 99);
    if (!Object.hasOwn(hostOptions, option) || !propertyName || propertyName.length > 100 ||
        !location || location.length > 100 || !units || read(form, "authority") !== "yes") return null;
    subject = "Furnished housing host inquiry";
    message = `Interest: ${hostOptions[option as keyof typeof hostOptions]}\nProperty: ${propertyName}\nCity and state: ${location}\nUnits: ${units}\nListing authority: affirmed`;
  }
  out.set("subject", subject);
  out.set("message", notes ? message + "\nNotes: " + notes : message);
  return out;
}