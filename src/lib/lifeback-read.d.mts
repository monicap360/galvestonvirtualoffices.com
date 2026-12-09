export type GvoLifeBackView = "leads" | "invoices" | "payments" | "quotes";
export type GvoLifeBackRow = {
  id: string; label: string; customer?: string; status: string; at: string | null;
  amount?: number; balance?: number; paid?: number; method?: string;
};
export function readGvoRows(db: unknown, view: GvoLifeBackView, tenantId: string): Promise<GvoLifeBackRow[]>;
export function handleLifeBackRead(request: Request, config: {
  secret?: string; tenantId?: string; nowMs?: number;
  read: (view: GvoLifeBackView, tenantId: string) => Promise<GvoLifeBackRow[]>;
}): Promise<Response>;
