import type { Metadata } from "next";
import { KitchenDemo } from "./kitchen-demo";

export const metadata: Metadata = {
  title: "Kitchen demo",
  description: "Start orders, mark them ready and hand them over with the customer's four-digit code. No sign-up.",
};

export default function Page() {
  return <KitchenDemo />;
}
