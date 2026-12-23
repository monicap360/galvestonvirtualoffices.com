"use client";
import { useEffect, useRef, useState } from "react";

export default function SandboxInvoiceCheckout({ invoiceId }: { invoiceId: string }) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    function restoreAfterBack(event: PageTransitionEvent) {
      if (!event.persisted) return;
      lock.current = false;
      setBusy(false);
    }
    window.addEventListener("pageshow", restoreAfterBack);
    return () => window.removeEventListener("pageshow", restoreAfterBack);
  }, []);

  async function start() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    let leaving = false;
    try {
      const response = await fetch("/api/paypal/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "invoice", id: invoiceId }),
      });
      const result = await response.json();
      if (!response.ok || typeof result?.approvalUrl !== "string") {
        setMessage(typeof result?.error === "string" ? result.error : "PayPal sandbox checkout is unavailable.");
        return;
      }
      const target = new URL(result.approvalUrl);
      if (target.origin !== "https://www.sandbox.paypal.com" || target.username || target.password ||
          !["/checkoutnow", "/checkoutnow/"].includes(target.pathname) || !target.searchParams.get("token")) {
        throw new Error("Invalid approval destination");
      }
      window.location.assign(target.href);
      leaving = true;
    } catch {
      setMessage("PayPal sandbox checkout could not start. No payment was confirmed.");
    } finally {
      if (!leaving) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  return <section className="mt-6 rounded-xl border border-amber-400/30 p-4 no-print">
    <h2 className="font-semibold text-amber-200">Approved PayPal sandbox test</h2>
    <p className="mt-1 text-sm text-slate-300">
      Use a PayPal sandbox account only. This test will not take real money, settle this invoice,
      confirm a reservation, or activate a mailbox or service. The normal payment instructions below still apply.
    </p>
    <button type="button" disabled={busy} onClick={start} className="btn-outline mt-3">
      {busy ? "Opening PayPal sandbox…" : "Test this approved invoice in PayPal"}
    </button>
    {message && <p role="alert" className="mt-2 text-sm text-red-300">{message}</p>}
  </section>;
}
