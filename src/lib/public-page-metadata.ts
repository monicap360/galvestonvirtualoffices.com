import type { Metadata } from "next";

const SITE_URL = "https://galvestonvirtualoffices.com";
const SITE_NAME = "Galveston Virtual Offices";

// Set metadata directly on indexable pages, not parent layouts: a checkout or
// sign-in child must never inherit its public landing page's canonical.
export function publicPageMetadata(path: string, title: string, description: string): Metadata {
  const url = new URL(path, SITE_URL).href;
  const socialTitle = `${title} · ${SITE_NAME}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "en_US",
      url,
      siteName: SITE_NAME,
      title: socialTitle,
      description,
      images: [{ url: "/galveston-hero.jpg", width: 2000, height: 1333, alt: SITE_NAME }],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: ["/galveston-hero.jpg"],
    },
  };
}
