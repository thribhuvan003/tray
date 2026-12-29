# Tray

**QR ordering for food stalls and canteens.** Customers order from a phone browser, the kitchen works through a live queue, and the money goes straight to the stall.

[Live site](https://trayy.vercel.app) · [Customer demo](https://trayy.vercel.app/demo/student) · [Kitchen demo](https://trayy.vercel.app/demo/kitchen) · [Owner demo](https://trayy.vercel.app/demo/admin)

[![CI](https://github.com/thribhuvan003/tray/actions/workflows/ci.yml/badge.svg)](https://github.com/thribhuvan003/tray/actions/workflows/ci.yml)

![Tray landing page](./docs/screenshot.png)

## Why I built it

At my college, a short lunch break could go entirely on the canteen queue. I wanted to order from the classroom and walk over when the food was ready. A college has several canteens, so each one needed its own menu, kitchen and private data inside one app.

## Try it

The demos run on sample data in your browser. No sign-in, and nothing is charged. Open them in the same browser with the same stall to follow one order from phone to kitchen to owner.

## How it works

1. An owner creates a stall and configures its menu and payment details.
2. A customer opens the menu, signs in, and places an order.
3. Payment is confirmed according to the stall's payment mode.
4. Staff prepare the order, mark it ready, and verify the customer's four-digit pickup code at collection.

Owners can manage availability, stock, staff access, orders, refunds, and reports. College administrators can oversee multiple canteens. The default order flow includes a kitchen queue; token-only service is also available for stalls using automatic Razorpay payments.

### Payments

| Mode | Confirmation | Refunds |
| --- | --- | --- |
| **Direct UPI** (default) | Customers pay the stall's UPI ID. Their claim enters the queue as unverified. Staff check their own bank or UPI app before confirming payment and starting preparation. | The merchant repays manually; Tray records the refund owed. |
| **Razorpay** (optional) | Checkout payments are verified on the server. Webhooks and reconciliation handle payment updates. | The server requests a gateway refund and tracks its status. |

A customer screenshot or pickup code is not proof of payment. Duplicate Razorpay capture events are handled idempotently. Database functions coordinate payment transitions and inventory reservations or releases.

## Architecture

![Tray architecture](./docs/architecture.svg)

Next.js 15, React 19, TypeScript and Tailwind CSS on Vercel. Supabase provides auth, PostgreSQL, storage and Realtime. Upstash handles rate limits and scheduled jobs.

| Problem | How it is handled | Decision |
| --- | --- | --- |
| Stalls must not see each other's data | PostgreSQL row-level security, plus role and tenant checks on the server. Service-role code skips RLS, so it filters by tenant itself. | [ADR 1](./docs/adr/0001-multi-tenant-via-rls.md) |
| The right person collects the food | A four-digit code, shown once the order is ready | [ADR 2](./docs/adr/0002-otp-at-ready.md) |
| Orders and payments that get stuck | Scheduled expiry and reconciliation | [ADR 3](./docs/adr/0003-qstash-scheduled-jobs.md) |
| A gateway sends the same event twice | Signatures are checked and captures are idempotent | [ADR 4](./docs/adr/0004-payment-mode-direct-upi.md) |
| Two orders want the last item | Database functions lock the stock row | [Migrations](./supabase/migrations) |

## Run locally

Use **Node.js 22** and **pnpm 10**, matching CI.

```bash
git clone https://github.com/thribhuvan003/tray.git
cd tray
pnpm install --frozen-lockfile
cp .env.example .env.local
```

Edit `.env.local` before starting the app. Use your own development Supabase project, not the example project's URL.

| Configuration | When needed |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required to start the app. Use the URL and public key from your Supabase project. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side provisioning and privileged operations. Keep this secret. |
| `APP_URL` | The app's origin; use `http://localhost:3000` locally. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Required for production builds and runtime. Development has an in-memory fallback. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | For Razorpay payments; start with test credentials and select Razorpay in the stall's payment settings. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional email; the sender must be verified in Resend. |
| `NVIDIA_API_KEY` | Optional. Turns on the "Ask about Tray" helper on the landing page. |
| `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Optional scheduled jobs. |

See [`.env.example`](./.env.example) for the template. Never put service-role, gateway, or webhook secrets in `NEXT_PUBLIC_*` variables.

For database-backed features, install the Supabase CLI and apply all migrations to your development project:

```bash
supabase link --project-ref YOUR_DEVELOPMENT_PROJECT_REF
supabase db push
```

Migrations live in [`supabase/migrations`](./supabase/migrations) and must run in filename order before the matching application is deployed. Apply the complete set rather than stopping at a migration mentioned in an older design document. Configure Supabase Auth's site URL and allowed redirect URLs for your app origin.

```bash
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Start with `/demo/student`, `/demo/kitchen`, or `/demo/admin` to explore the UI without creating production data.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm demo:verify
pnpm build
```

`demo:verify` checks source and route contracts. To run browser checks, install Chromium with `pnpm exec playwright install chromium`, then keep the built app running with `pnpm start` in another terminal:

```bash
pnpm demo:verify:e2e
pnpm landing:audit
```

The landing audit captures desktop, tablet, and mobile layouts and checks accessibility. Set `DEMO_BASE` or `LANDING_BASE` to test another deployment; both scripts also accept `--base=https://example.com`.

## Repository layout

| Path | Contents |
| --- | --- |
| [`src/app`](./src/app) | Pages, server actions, API routes, and demo portals |
| [`src/components`](./src/components) | Landing page, portal UI, and shared components |
| [`src/lib`](./src/lib) | Auth, tenant resolution, payments, rate limits, and Supabase clients |
| [`src/__tests__`](./src/__tests__) | Vitest tests |
| [`supabase/migrations`](./supabase/migrations) | Schema, permissions, and transactional database functions |
| [`scripts`](./scripts) | Demo verification and landing-page browser checks |

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development conventions and [SECURITY.md](./SECURITY.md) for private vulnerability reporting.

## License

[MIT](./LICENSE)
