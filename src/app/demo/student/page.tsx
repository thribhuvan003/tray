import type { Metadata } from "next";
import { StudentDemo } from "./student-demo";

export const metadata: Metadata = {
  title: "Customer demo",
  description: "Pick a stall, order from its menu, pay with a pretend UPI payment and get a four-digit pickup code. No sign-up.",
};

export default function Page() {
  return <StudentDemo />;
}
