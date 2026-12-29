import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";
import { AuthRescue } from "@/components/auth-rescue";
import { trayFontVars } from "@/components/landing/fonts";
import "./globals.css";

// Numbers, prices and order codes. Everything else uses the landing pair.
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
  preload: false,
});

const SITE_URL = process.env.APP_URL ?? "https://trayy.vercel.app";

export const metadata: Metadata = {
  title: {
    default: "Tray: QR ordering for food stalls and canteens",
    template: "%s · Tray",
  },
  description:
    "Food stalls and canteens take orders by QR. Customers order from their phones, pay the stall by UPI and come to the counter when the food is ready.",
  applicationName: "Tray",
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  keywords: [
    "Tray",
    "street food ordering app",
    "food stall QR ordering",
    "tiffin center ordering software",
    "UPI direct payment ordering",
    "zero commission food ordering",
    "QR menu ordering",
    "food ordering near PG hostels",
    "skip the queue",
  ],
  openGraph: {
    title: "Tray: Lunch without the queue",
    description:
      "Food stalls and canteens take orders by QR. Customers order from their phones, pay the stall by UPI and come to the counter when the food is ready.",
    url: SITE_URL,
    siteName: "Tray",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Tray: Lunch without the queue",
    description:
      "Food stalls and canteens take orders by QR. Customers order from their phones, pay the stall by UPI and come to the counter when the food is ready.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
  verification: {
    google:
      process.env.GOOGLE_SITE_VERIFICATION ??
      "bdXPEujT8mmPWOU_WIdpaMTSjJYIKyEIoDM9XwTCxF8",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0c0a" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Blocking inline script: resolve theme synchronously before first paint so
  // dark-mode users never see a white flash (FOUC). Mirrors the logic in
  // ThemeProvider; that effect later re-applies idempotently.
  const fouc = `(()=>{try{var t=localStorage.getItem('tray:theme')||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.setAttribute('data-theme',d?'dark':'light');if(sessionStorage.getItem('tray_landing_intro_seen')==='1'){r.classList.add('tl-intro-seen');}}catch(e){}})();`;

  return (
    <html
      lang="en"
      className={`${trayFontVars} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: fouc }} />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "SoftwareApplication",
              name: "Tray",
              applicationCategory: "BusinessApplication",
              operatingSystem: "Web",
              url: SITE_URL,
              description:
                "Zero-commission ordering platform for street food stalls, tiffin centers, and canteens. Customers order from the stall's QR, pay its UPI directly, and pick up with a token while owners track orders and revenue in real time.",
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
              publisher: { "@type": "Organization", name: "Tray", url: SITE_URL },
            }),
          }}
        />
        <AuthRescue />
        {children}
        <Toaster
          position="top-center"
          richColors
          toastOptions={{ style: { fontFamily: "var(--font-sans)" } }}
        />
        <Analytics />
      </body>
    </html>
  );
}
