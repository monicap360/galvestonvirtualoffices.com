import Link from "next/link";
import Image from "next/image";
import { getProfile } from "@/lib/session";
import {
  getMobileNavigation,
  getSiteHeaderClassName,
  publicNavigation,
} from "@/lib/site-navigation";

export default async function SiteNav() {
  const { profile } = await getProfile();
  const isStaff = profile?.role === "admin" || profile?.role === "owner";

  return (
    <header className={getSiteHeaderClassName()}>
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-2 py-2.5 sm:gap-4 sm:px-4 sm:py-3">
        <Link href="/" className="group flex min-w-0 items-center gap-1.5 text-white sm:gap-2.5">
          <Image
            src="/gvo-logo-mark.png"
            alt="GalvestonVirtualOffices.com desk and chair logo"
            width={132}
            height={132}
            priority
            sizes="(min-width: 640px) 132px, 108px"
            className="h-[108px] w-[108px] shrink-0 rounded-lg object-cover ring-1 ring-inset ring-white/20 shadow-[0_0_22px_-4px_rgba(16,185,129,0.6)] transition-transform group-hover:scale-105 sm:h-[132px] sm:w-[132px] sm:rounded-xl"
          />
          <span className="min-w-0 leading-[1.05] sm:leading-tight">
            <span className="block text-[12px] font-bold tracking-tight sm:text-[15px]">GalvestonVirtual<br className="sm:hidden" />Offices.com</span>
            <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300/80 sm:block">Virtual Offices · Mailboxes · AI Support</span>
          </span>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-emerald-300 [&::-webkit-details-marker]:hidden">
              Services
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true">
                <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className="absolute left-1/2 top-full mt-3 w-64 -translate-x-1/2 rounded-2xl border border-white/10 bg-slate-950/95 p-2 shadow-2xl shadow-black/40 backdrop-blur-xl">
              <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/70">Services</p>
              {publicNavigation.services.map((link) => (
                <Link key={link.href} href={link.href} className="block rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-emerald-400/10 hover:text-emerald-200">
                  {link.label}
                </Link>
              ))}
            </div>
          </details>

          {publicNavigation.primary.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-emerald-300">
              {link.label}
            </Link>
          ))}
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          {profile ? (
            <>
              {isStaff && (
                <Link href="/admin" className="btn-ghost hidden sm:inline-flex">
                  Admin
                </Link>
              )}
              <Link href="/dashboard" className="btn-primary">
                Dashboard
              </Link>
            </>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">
                Log in
              </Link>
              <Link href="/signup" className="btn-primary">
                Sign up
              </Link>
            </>
          )}
        </div>

        <details className="group relative shrink-0 lg:hidden">
          <summary className="btn-outline flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 [&::-webkit-details-marker]:hidden" aria-label="Open navigation menu">
            Menu
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true">
              <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <div className="absolute right-0 top-full mt-3 max-h-[calc(100dvh-9rem)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/95 p-3 shadow-2xl shadow-black/50 backdrop-blur-xl">
            <p className="px-3 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-300/70">Explore</p>
            <div className="grid gap-1 sm:grid-cols-2">
              {getMobileNavigation().map((link) => (
                <Link key={link.href} href={link.href} className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-emerald-400/10 hover:text-emerald-200">
                  {link.label}
                </Link>
              ))}
            </div>

            <div className="mt-3 grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-2">
              <a href="tel:+14094027908" className="btn-outline justify-center">(409) 402-7908</a>
              <Link href="/contact" className="btn-outline justify-center">Book a call</Link>
              {profile ? (
                <>
                  {isStaff && <Link href="/admin" className="btn-ghost justify-center">Admin</Link>}
                  <Link href="/dashboard" className="btn-primary justify-center">Dashboard</Link>
                </>
              ) : (
                <>
                  <Link href="/login" className="btn-ghost justify-center">Log in</Link>
                  <Link href="/signup" className="btn-primary justify-center">Sign up</Link>
                </>
              )}
            </div>
          </div>
        </details>
      </nav>
      <div className="border-t border-white/10 px-3 pb-2 pt-2 lg:hidden">
        <a
          href="tel:+14094027908"
          className="mx-auto flex min-h-11 w-full max-w-sm items-center justify-center gap-2 rounded-lg bg-emerald-300 px-3 py-2 text-center text-sm font-bold text-slate-950 hover:bg-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
        >
          <span>Call</span>
          <span>(409) 402-7908</span>
          <span className="sr-only">, Galveston Virtual Offices</span>
        </a>
      </div>
    </header>
  );
}
