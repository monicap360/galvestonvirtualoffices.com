import { notFound } from "next/navigation";
import { getTenant } from "@/lib/tenant";

export default async function HousingLayout({ children }: { children: React.ReactNode }) {
  const tenant = await getTenant();
  if (!tenant || tenant.slug !== "galveston") notFound();
  return children;
}
