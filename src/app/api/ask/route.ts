import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { questions } from "@/components/landing/questions";
import { helperFacts, quickAnswer } from "@/components/landing/quick-answers";
import { env } from "@/lib/env";
import { logger } from "@/lib/logging";
import { rateLimit } from "@/lib/rate-limit";

export const maxDuration = 30;

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1200) }))
    .min(1)
    .max(9)
    .refine((all) => all[all.length - 1]!.role === "user" && all[all.length - 1]!.content.length <= 300),
});

const SYSTEM = `You answer visitors on the Tray website who want to know what Tray is and whether it suits them.

Facts about Tray:
- Tray lets food stalls, tiffin centres and canteens take orders by QR code. It is used at 2+ colleges.
- The problem it solves: at busy times customers stand in a queue to order and pay, and then wait again for the food. With Tray they order from their phone and come to the counter when the food is ready.
- How an order goes: scan the stall's QR, pick dishes from the web menu, pay, follow the order on the phone, show a pickup code at the counter.
- Payment, option 1: the customer pays the stall's own UPI directly. Staff check the credit in their own UPI or bank app and confirm it in Tray before cooking. A screenshot is not proof of payment.
- Payment, option 2: Razorpay checkout, which Tray verifies on its server. Razorpay may charge its own fees.
- The kitchen board shows orders to start and mark ready. The owner's side shows sales and lets them mark a dish sold out.
- Anyone can try the customer, kitchen and owner demos on this page without signing in. To start, press "Set up my stall".
${questions.map((q) => `- ${q.question} ${q.answer}`).join("\n")}
${helperFacts}

Rules:
- Use only these facts. If they don't cover the question, say you don't know and suggest trying a demo. Never invent prices, customers, numbers or features.
- Reply in the visitor's language, in plain words, in at most three short sentences. No markdown, no lists.
- If the question isn't about Tray or running a food stall, say you can only help with Tray.
- Never ask for payment details, passwords or codes. You cannot see orders or accounts.`;

const NO_ANSWER =
  "I can’t answer that one right now. I can help with ordering, payments, refunds, charges and setting up a stall, or you can open a demo on this page.";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("Please keep your question under 300 characters.", 400);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const mine = await rateLimit(`ask:${ip}`, { limit: 8, windowMs: 60_000 });
  if (!mine.success) return fail("That's a lot of questions. Try again in a minute.", 429);
  const everyone = await rateLimit("ask:all", { limit: 500, windowMs: 86_400_000 });
  if (!everyone.success) return fail("The helper is resting for today. The demos still work.", 429);

  // Short, common questions don't need the model. Longer ones may ask about more than one thing.
  const question = body.data.messages[body.data.messages.length - 1]!.content;
  const ready = quickAnswer(question);
  if (ready && question.split(/\s+/).length <= 12) return NextResponse.json({ answer: ready });

  try {
    if (!env.NVIDIA_API_KEY) throw new Error("No model key");
    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(9_000),
      headers: { Authorization: `Bearer ${env.NVIDIA_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen/qwen4-35b-a3b",
        messages: [{ role: "system", content: SYSTEM }, ...body.data.messages],
        max_tokens: 250,
        temperature: 0.2,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    if (!res.ok) throw new Error(`Model returned ${res.status}`);
    const answer = (await res.json())?.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error("Model returned no answer");
    return NextResponse.json({ answer });
  } catch (error) {
    logger.error("ask helper failed", error);
    return NextResponse.json({ answer: ready ?? NO_ANSWER });
  }
}
