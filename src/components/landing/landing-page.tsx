import Link from "next/link";
import { FilmSection } from "./film-section";
import { trayFontVars } from "./fonts";
import { LiveCounter } from "./live-counter/LiveCounter";
import { Masthead } from "./masthead";
import { PaymentPath } from "./payment-path";
import { SignMaker } from "./sign-maker/SignMaker";
import "./theme.css";
import "./landing.css";

const demos = [
  {
    title: "Customer",
    href: "/demo/student",
    description: "Browse a menu, place a sample order and follow it to pickup.",
  },
  {
    title: "Kitchen",
    href: "/demo/kitchen",
    description: "Start an order, mark it ready and check the pickup code.",
  },
  {
    title: "Owner",
    href: "/demo/admin",
    description: "Look through sample sales, and mark a dish as sold out.",
  },
];

const questions = [
  {
    question: "Does Tray take a cut of each order?",
    answer:
      "No. Tray does not charge an order commission. Your payment provider may have its own charges.",
  },
  {
    question: "Do customers need to install an app?",
    answer:
      "No. Your QR opens a web menu on their phone. They sign in when they place a real order.",
  },
  {
    question: "Do I need a kitchen screen?",
    answer:
      "No. A small stall can run everything from the counter. The kitchen board is there if someone else does the cooking.",
  },
  {
    question: "What do I need to start?",
    answer:
      "An account, your menu with prices, and a way to be paid. You and your customers both need an internet connection.",
  },
];

export function LandingPage() {
  return (
    <div className={`lp tray-theme ${trayFontVars}`} id="top">
      <a className="lp-skip" href="#main">
        Skip to content
      </a>
      <Masthead />
      <main id="main">
        <section className="lp-hero" aria-labelledby="hero-title">
          <div className="lp-wrap">
            <h1 id="hero-title">Lunch without the queue.</h1>
            <div className="lp-hero-row">
              <div>
                <p className="lp-lede">
                  Tray lets food stalls and canteens take orders by QR. Customers order from their
                  phones and come to the counter when the food is ready.
                </p>
                <p className="lp-used">Used at 2+ colleges.</p>
              </div>
              <div className="lp-actions">
                <Link href="/get-started" className="lp-button">
                  Set up my stall
                </Link>
                <a href="#walkthrough" className="lp-button lp-button-plain">
                  Try one order
                </a>
              </div>
            </div>
            <div id="walkthrough">
              <h2 className="sr-only">Try one order</h2>
              <LiveCounter />
            </div>
          </div>
        </section>

        <FilmSection />

        <section className="lp-board" aria-labelledby="board-title">
          <div className="lp-wrap">
            <h2 id="board-title">Paint your stall board</h2>
            <SignMaker />
          </div>
        </section>

        <section className="lp-pay" aria-labelledby="pay-title">
          <div className="lp-wrap">
            <h2 id="pay-title">The money goes straight to your UPI</h2>
            <PaymentPath />
            <div className="lp-pay-notes">
              <p className="lp-pay-main">
                Your staff look for the credit in their own UPI or bank app, then confirm it in
                Tray before cooking. A screenshot from the customer is not proof of payment.
              </p>
              <p>
                If you would rather not check each payment by hand, Tray also supports Razorpay.
                Customers pay through its checkout and Tray verifies the payment on the server.
                Razorpay may charge its own fees.
              </p>
            </div>
          </div>
        </section>

        <section className="lp-demos" id="demos" aria-labelledby="demos-title">
          <div className="lp-wrap">
            <div className="lp-demos-head">
              <h2 id="demos-title">Try each side yourself</h2>
              <p>The demos use sample data. You don’t need to sign in, and nobody is charged.</p>
            </div>
            <ul>
              {demos.map(({ title, href, description }) => (
                <li key={href}>
                  <Link href={href}>
                    <span className="lp-demo-title">{title}</span>
                    <span className="lp-demo-text">{description}</span>
                    <span className="lp-demo-open">Open the demo</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-questions" id="trust" aria-labelledby="questions-title">
          <div className="lp-wrap">
            <h2 id="questions-title">Before you set up</h2>
            <dl>
              {questions.map(({ question, answer }) => (
                <div key={question}>
                  <dt>{question}</dt>
                  <dd>{answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="lp-closing" aria-labelledby="closing-title">
          <div className="lp-wrap">
            <h2 id="closing-title">Put your name on the board.</h2>
            <Link href="/get-started" className="lp-button">
              Set up my stall
            </Link>
          </div>
        </section>
      </main>
      <footer className="lp-footer">
        <div className="lp-wrap">
          <p>Tray, an ordering system for food stalls and canteens</p>
          <nav aria-label="Footer">
            <Link href="/legal/terms">Terms</Link>
            <Link href="/legal/privacy">Privacy</Link>
            <a href="https://github.com/thribhuvan003/tray" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
