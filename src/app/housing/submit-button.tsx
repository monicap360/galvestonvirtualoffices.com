"use client";

import { useFormStatus } from "react-dom";

export function InquirySubmit({ children, className }: { children: string; className: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} aria-disabled={pending} className={`${className} disabled:opacity-60`}>{pending ? "Sending…" : children}</button>;
}
