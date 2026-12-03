export const pricingInquiries = {
  office: {
    label: "Office and coworking pricing",
    prompt: "Tell us your preferred dates, how many people need space, and whether you want a desk or private office.",
  },
  mailbox: {
    label: "Mailbox pricing",
    prompt: "Tell us what you expect to receive and whether you need local pickup, scanning, or forwarding.",
  },
  website: {
    label: "Website and platform pricing",
    prompt: "Tell us what you want to build, the features you need, and your target launch date.",
  },
} as const;

export type PricingInquiry = keyof typeof pricingInquiries;

export function pricingInquiryHref(quote: PricingInquiry, item?: string) {
  return { pathname: "/contact", query: item ? { quote, item } : { quote } };
}

export function parsePricingInquiry(value: unknown): PricingInquiry | undefined {
  if (value === "office" || value === "mailbox" || value === "website") return value;
  return undefined;
}
