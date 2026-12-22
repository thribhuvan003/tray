"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { cleanStallName, MAX_STALL_NAME_LENGTH } from "@/lib/stall-name";
import { fitSign, type Measure } from "./fit-sign";
import { PAINTS } from "./paints";
import { SAMPLE_MENU_URL, SHAPES, Sign } from "./Sign";
import "./sign-maker.css";

const BLANK_SIGN = "Your stall name";
// Shrikhand only draws Latin letters. Anything else is lettered in heavy Mukta
// or the visitor's own script font, so the weights stay even.
const OTHER_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

/** Close enough to lay out the first render, before the fonts can be measured. */
const estimate: Measure = (text) => ({
  left: 0,
  right: Math.max(1, Array.from(text).length) * 62,
  ascent: 76,
  descent: 20,
});

function measureWith(letters: Element): Measure {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return estimate;
  const style = getComputedStyle(letters);
  context.font = `${style.fontWeight} 100px ${style.fontFamily}`;
  return (text) => {
    const ink = context.measureText(text);
    return {
      left: ink.actualBoundingBoxLeft,
      right: Math.max(ink.actualBoundingBoxRight, 1),
      ascent: Math.max(ink.actualBoundingBoxAscent, 1),
      descent: Math.max(ink.actualBoundingBoxDescent, 0),
    };
  };
}

export function SignMaker() {
  const [typed, setTyped] = useState("");
  const [paint, setPaint] = useState(PAINTS[0]);
  const [measure, setMeasure] = useState<Measure>(() => estimate);
  const board = useRef<HTMLDivElement>(null);

  const name = cleanStallName(typed);
  const lettering = name || BLANK_SIGN;
  const script = OTHER_SCRIPT.test(lettering) ? "other" : "latin";

  // Re-measure once the lettering font for this script has arrived.
  useEffect(() => {
    let current = true;
    const letters = board.current?.querySelector(".sm-letters");
    if (!letters) return;
    const style = getComputedStyle(letters);
    const update = () => {
      if (current) setMeasure(() => measureWith(letters));
    };
    document.fonts
      .load(`${style.fontWeight} 100px ${style.fontFamily}`, lettering)
      .then(update, update);
    return () => {
      current = false;
    };
  }, [lettering, script]);

  const layouts = useMemo(
    () => ({
      wide: fitSign(lettering, measure, SHAPES.wide.box),
      tall: fitSign(lettering, measure, SHAPES.tall.box),
    }),
    [lettering, measure],
  );

  return (
    <div className="sm">
      <div className="sm-controls">
        <div className="sm-name">
          <label htmlFor="stall-name">Stall name</label>
          <input
            id="stall-name"
            type="text"
            value={typed}
            placeholder="Type it here"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(event) =>
              setTyped(Array.from(event.target.value).slice(0, MAX_STALL_NAME_LENGTH).join(""))
            }
          />
        </div>
        <fieldset className="sm-paints">
          <legend>Paint</legend>
          <div>
            {PAINTS.map((option) => (
              <label key={option.id}>
                <input
                  type="radio"
                  name="sign-paint"
                  value={option.id}
                  checked={option.id === paint.id}
                  onChange={() => setPaint(option)}
                />
                <svg viewBox="0 0 44 44" aria-hidden="true">
                  <path
                    d="M6 14C10 4 30 2 38 10C44 18 41 34 32 39C22 44 8 41 4 31C2 25 3 19 6 14Z"
                    fill={option.board}
                  />
                  <path d="M12 24C18 16 27 15 33 19" stroke={option.letter} strokeWidth="6" strokeLinecap="round" fill="none" />
                </svg>
                <span>{option.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="sm-board" data-script={script} ref={board}>
        <Sign name={lettering} shapeName="wide" paint={paint} layout={layouts.wide} />
        <Sign name={lettering} shapeName="tall" paint={paint} layout={layouts.tall} />
      </div>
      <div className="sm-after">
        <Link
          className="lp-button"
          href={name ? `/get-started?stall=${encodeURIComponent(name)}` : "/get-started"}
        >
          Set up my stall
        </Link>
        <p>
          The QR on this board is a sample. Scan it, or{" "}
          <a href={SAMPLE_MENU_URL}>open the sample menu</a>. Your own QR comes with setup.
        </p>
      </div>
    </div>
  );
}
