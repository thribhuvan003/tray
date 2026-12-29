"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "./ask-tray.css";

type Message = { role: "user" | "assistant"; content: string };

/** Answered on the spot, without calling the model. */
const starters = [
  {
    question: "What is Tray for?",
    answer:
      "It takes food orders by QR. Customers scan your code, order and pay on their phone, and come to the counter when the food is ready.",
  },
  {
    question: "Why not just queue at the counter?",
    answer:
      "In a queue, people wait to order and then wait again for the food. With Tray they wait wherever they like, and your counter only handles pickups.",
  },
  {
    question: "How do I get paid?",
    answer:
      "Customers pay your own UPI directly. You check the credit in your UPI app and confirm it in Tray before cooking. Razorpay checkout is there if you don’t want to check by hand.",
  },
];

export function AskTray() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy, error]);

  async function ask(question: string) {
    const content = question.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: "user", content }];
    setMessages(next);
    setDraft("");
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-7) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages([...next, { role: "assistant", content: data.answer }]);
    } catch (cause) {
      // Put the question back so it can be sent again.
      setMessages(messages);
      setDraft(content);
      setError((cause instanceof Error && cause.message) || "The helper didn't answer. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="lp-ask"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <section id="lp-ask-panel" className="lp-ask-panel" aria-label="Ask about Tray" hidden={!open}>
        <p className="lp-ask-title">Ask about Tray</p>
        <div className="lp-ask-log" ref={log} role="log">
          {messages.length === 0 && !busy && (
            <div className="lp-ask-starters">
              <p>New here? Start with one of these.</p>
              {starters.map(({ question, answer }) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => {
                    setMessages([
                      { role: "user", content: question },
                      { role: "assistant", content: answer },
                    ]);
                    input.current?.focus();
                  }}
                >
                  {question}
                </button>
              ))}
            </div>
          )}
          {messages.map((message, index) => (
            <p key={index} className={`lp-ask-${message.role}`}>
              {message.content}
            </p>
          ))}
          {busy && <p className="lp-ask-assistant lp-ask-busy">Writing an answer</p>}
          {error && <p className="lp-ask-error">{error}</p>}
        </div>
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            ask(draft);
          }}
        >
          <input
            ref={input}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={300}
            aria-label="Your question"
            placeholder="Your question"
            autoComplete="off"
          />
          <button type="submit" disabled={busy || !draft.trim()}>
            Ask
          </button>
        </form>
        <p className="lp-ask-note">Answers come from AI and can be wrong. Don’t share payment details.</p>
      </section>
      <button
        ref={toggle}
        type="button"
        className="lp-ask-toggle"
        aria-expanded={open}
        aria-controls="lp-ask-panel"
        onClick={() => setOpen(!open)}
      >
        {open ? "Close" : "Ask about Tray"}
      </button>
    </div>
  );
}
