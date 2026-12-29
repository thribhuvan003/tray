import { FilmPlayer } from "./film-player";
import "./film.css";

export function FilmSection() {
  return (
    <section className="lp-film-section" aria-labelledby="film-title">
      <div className="lp-wrap lp-film-grid">
        <FilmPlayer />
        <div className="lp-film-words" id="film-summary">
          <h2 id="film-title">One order, start to finish</h2>
          <p>A customer scans the stall’s QR, orders a masala dosa and a filter coffee, and pays ₹95 by UPI.</p>
          <p>
            The kitchen sees the order, checks the money has arrived, and starts cooking.
          </p>
          <p>
            When it is ready, the customer gets a four-digit code. They show it at the counter,
            take their lunch, and the owner’s sales for the day go up by ₹95.
          </p>
        </div>
      </div>
    </section>
  );
}
