import { Mukta, Shrikhand } from "next/font/google";

const shrikhand = Shrikhand({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-shrikhand",
  display: "swap",
});

// Only Latin is loaded up front. The browser fetches Hindi letters when a page has them.
const mukta = Mukta({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-tray-body",
  display: "swap",
});

/** Put on the same element as the `tray-theme` class. */
export const trayFontVars = `${shrikhand.variable} ${mukta.variable}`;
