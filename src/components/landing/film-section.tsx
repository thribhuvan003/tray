import { FilmPlayer } from "./film-player";
import "./film.css";

const steps = [
  { title: "Scan, order and pay", text: "The customer scans your QR, picks dishes and pays by UPI." },
  { title: "You cook", text: "The order appears in your kitchen. Check the money has arrived, then start." },
  { title: "They collect", text: "When it’s ready the customer gets a four-digit code to show at your counter." },
];

export function FilmSection() {
  return (
    <section className="lp-film-section" id="how" aria-labelledby="film-title">
      <div className="lp-wrap lp-film-grid">
        <FilmPlayer />
        <div className="lp-film-words" id="film-summary">
          <h2 id="film-title">How one order works</h2>
          <ol className="lp-steps">
            {steps.map(({ title, text }) => (
              <li key={title}>
                <strong>{title}</strong>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
