import { LandingPage } from "@/components/landing/landing-page";
import type { Metadata } from "next";

const title = "Tray: QR ordering for food stalls and canteens";
const description =
  "Customers order from their phones and collect with a four-digit code. Payments can go straight to your stall's own UPI ID. No order commission.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description },
  twitter: { card: "summary_large_image", title, description },
};

export default function Page() {
  // The marketing page is tenant-neutral and can be statically served from the
  // edge. Tenant-specific discovery and ordering live under /c/[slug].
  return <LandingPage />;
}
