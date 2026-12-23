type Feature = "drafts" | "directory";
type Environment = Readonly<Record<string, string | undefined>>;

export function housingMarketEnabled(feature: Feature, env: Environment = process.env): boolean {
  return env[feature === "drafts" ? "GVO_HOUSING_DRAFTS_ENABLED" : "GVO_HOUSING_DIRECTORY_ENABLED"] === "true";
}

export type HousingDraft = {
  title: string; description: string; city: string; region: string;
  bedrooms: number; bathrooms: number; max_guests: number; minimum_nights: number; allows_pets_by_approval: boolean;
};

function str(f: FormData, key: string): string {
  const v = f.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function boundedNumber(f: FormData, key: string, min: number, max: number, half = false): number | null {
  const v = str(f, key);
  if (!(half ? /^(?:\d{1,3})(?:\.0|\.5)?$/ : /^\d{1,3}$/).test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
}

export function parseHousingDraft(f: FormData): HousingDraft | null {
  const title = str(f, "title"), description = str(f, "description");
  const city = str(f, "city"), region = str(f, "region").toUpperCase();
  const bedrooms = boundedNumber(f, "bedrooms", 0, 20), bathrooms = boundedNumber(f, "bathrooms", 0.5, 20, true);
  const max_guests = boundedNumber(f, "maxGuests", 1, 50), minimum_nights = boundedNumber(f, "minimumNights", 30, 365);
  if (f.get("website") || str(f, "authority") !== "yes" ||
      title.length < 3 || title.length > 100 || description.length < 8 || description.length > 3000 ||
      city.length < 2 || city.length > 80 || !/^[A-Z]{2}$/.test(region) ||
      bedrooms === null || bathrooms === null || max_guests === null || minimum_nights === null) return null;
  return { title, description, city, region, bedrooms, bathrooms, max_guests, minimum_nights,
    allows_pets_by_approval: str(f, "pets") === "yes" };
}

export function housingDraftId(value: unknown): string | null {
  return typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value) ? value : null;
}

export type HousingDraftSession = {
  tenant: { id: string; slug: string } | null;
  profile: { id: string; tenant_id: string } | null;
  user: { id: string } | null;
};

export function housingDraftOwner({ tenant, profile, user }: HousingDraftSession) {
  if (!tenant || tenant.slug !== "galveston" || !profile || !user || profile.id !== user.id ||
      profile.tenant_id !== tenant.id) return null;
  return { tenant_id: tenant.id, owner_id: user.id };
}

export function housingDraftInsert(session: HousingDraftSession, fields: HousingDraft, uuid: string) {
  const owner = housingDraftOwner(session);
  if (!owner || !housingDraftId(uuid)) return null;
  const handle = fields.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 44).replace(/-+$/, "");
  return { ...fields, ...owner, slug: (handle || "residence") + "-" + uuid.replaceAll("-", "").toLowerCase(), moderation_state: "draft" };
}
