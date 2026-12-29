import Link from "next/link";
import { SignupForm } from "@/components/portal-student/signup-form";
import { headers } from "next/headers";
import "../login/login.css";

export const metadata = { title: "Create account" };

const ROLE_COPY = {
  student: {
    headline: "Start ordering. No more queues.",
    sub: "Any email works: personal, college or work.",
  },
  kitchen: {
    headline: "Join the kitchen crew.",
    sub: "Your admin should invite you directly. If you don't have an invite, ask them.",
  },
  owner: {
    headline: "Launch your canteen system.",
    sub: "Any email works. You'll set up your canteen in the next step.",
  },
} as const;

type RoleKey = keyof typeof ROLE_COPY;

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; role?: string }>;
}) {
  const sp = await searchParams;
  const h = await headers();
  const slug = h.get("x-tenant-slug") ?? "";
  const role: RoleKey = sp.role === "owner" || sp.role === "kitchen" ? sp.role : "student";
  const copy = ROLE_COPY[role];

  return (
    <div className="tray-login">
      <a className="login-skip" href="#signup-main">
        Skip to sign up
      </a>
      <header className="login-header">
        <Link href="/" className="login-brand" aria-label="Tray home">
          Tray
        </Link>
        <Link href="/#demos" className="login-back">
          Explore the demos
        </Link>
      </header>
      <main id="signup-main" className="login-main">
        <div className="login-card">
          <h1>{copy.headline}</h1>
          <p className="login-intro">{copy.sub}</p>
          <SignupForm next={sp.next ?? "/"} tenantSlug={slug} allowedDomain={null} />
          <p className="login-signup">
            Already have an account?{" "}
            <Link href={`/login?next=${encodeURIComponent(sp.next ?? "/")}&role=${role}`}>Sign in</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
