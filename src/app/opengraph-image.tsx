import { ImageResponse } from "next/og";
import { shareArt } from "@/components/landing/og-art";

export const runtime = "edge";
export const alt =
  "Painted sign reading Lunch without the queue. Tray, QR ordering for food stalls and canteens.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img
          src={`data:image/svg+xml,${encodeURIComponent(shareArt())}`}
          width={size.width}
          height={size.height}
          style={{ position: "absolute", top: 0, left: 0 }}
        />
        <div
          style={{ position: "absolute", left: 98, bottom: 92, fontSize: 38, color: "#f6faf8" }}
        >
          QR ordering for food stalls and canteens
        </div>
      </div>
    ),
    { ...size },
  );
}
