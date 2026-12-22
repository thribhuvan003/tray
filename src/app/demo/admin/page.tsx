import type { Metadata } from "next";
import { AdminDemo } from "./admin-demo";

export const metadata: Metadata = {
  title: "Owner demo",
  description: "Today's sales and orders, menu prices, staff access and an activity log for a sample stall. No sign-up.",
};

export default function Page() {
  return <AdminDemo />;
}
