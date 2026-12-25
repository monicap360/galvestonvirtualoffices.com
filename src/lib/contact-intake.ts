import { z } from "zod";

const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z.string().trim().max(40),
  subject: z.string().trim().max(160),
  message: z.string().trim().min(1).max(4000),
});

type Contact = z.infer<typeof contactSchema>;
type ContactMail = { to: string; subject: string; text: string };

export async function processContact(
  form: FormData,
  officeEmail: string | null,
  save: (contact: Contact) => PromiseLike<{ error: unknown; alreadySaved?: boolean }>,
  send: (message: ContactMail) => Promise<boolean>,
): Promise<"invalid" | "save-failed" | "saved" | "receipt-accepted" | "already-saved"> {
  const fields = Object.fromEntries(
    Object.keys(contactSchema.shape).map((key) => [key, form.get(key) ?? ""]),
  );
  const parsed = contactSchema.safeParse(fields);
  if (!parsed.success || form.get("website")) return "invalid";

  try {
    const { error, alreadySaved } = await save(parsed.data);
    if (error) return "save-failed";
    if (alreadySaved) return "already-saved";
  } catch {
    return "save-failed";
  }

  const office = z.email().safeParse(officeEmail?.trim());
  const [receipt, notice] = await Promise.allSettled([
    send({
      to: parsed.data.email,
      subject: "Galveston Virtual Offices received your message",
      text: "Thanks for contacting Galveston Virtual Offices. We received your message and our team will follow up. For account access, visit https://galvestonvirtualoffices.com/login.",
    }),
    office.success
      ? send({
          to: office.data,
          subject: "New Galveston Virtual Offices contact message",
          text: "A new contact message is available in the Galveston Virtual Offices staff dashboard. Open Admin → Messages to review and respond.",
        })
      : Promise.resolve(false),
  ]);

  if (notice.status !== "fulfilled" || !notice.value) console.warn("[contact] office notification unavailable");
  if (receipt.status === "fulfilled" && receipt.value) return "receipt-accepted";
  console.warn("[contact] customer receipt unavailable");
  return "saved";
}
