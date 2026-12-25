import { createHash } from "node:crypto";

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
// Use the existing UUID primary key. A fresh form can intentionally submit
// the same details again; replaying that form cannot insert a second row.
export function housingRequestNonce(value: unknown): string | undefined {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value.toLowerCase() : undefined;
}

type HousingContactFields = {
  name: string; email: string; phone: string; subject: string; message: string;
};

type HousingContactRow = Omit<HousingContactFields, "phone"> & {
  id: string; tenant_id: string; phone: string | null;
};

export function housingContactId(tenantId: string, nonce: string, contact: HousingContactFields): string {
  const bytes = createHash("sha256").update(JSON.stringify([
    "housing-contact-v1", tenantId, nonce, contact.name, contact.email,
    contact.phone || null, contact.subject, contact.message,
  ])).digest().subarray(0, 16);
  // RFC 9562 UUID v8: application-specific digest, standard variant.
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export async function saveHousingContact(
  tenantId: string, nonce: string, contact: HousingContactFields,
  insert: (row: HousingContactRow) => PromiseLike<{ error: unknown }>,
  findExisting: (id: string, tenantId: string) => PromiseLike<HousingContactRow | null>,
): Promise<{ error: unknown; alreadySaved?: boolean }> {
  const row: HousingContactRow = {
    ...contact, phone: contact.phone || null,
    id: housingContactId(tenantId, nonce, contact), tenant_id: tenantId,
  };
  const { error } = await insert(row);
  if (!error || typeof error !== "object" || !("code" in error) || error.code !== "23505") return { error };
  // A global primary-key conflict alone does not prove successful receipt.
  // Read only this exact row in the same tenant; never expose its content.
  try {
    const existing = await findExisting(row.id, tenantId);
    if (existing && (Object.keys(row) as (keyof HousingContactRow)[]).every(key => existing[key] === row[key])) {
      return { error: null, alreadySaved: true };
    }
  } catch {
    // Preserve uncertainty when the prior write cannot be verified.
  }
  return { error };
}
