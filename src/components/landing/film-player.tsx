"use client";

import { useRef, useState } from "react";

type State = "poster" | "playing" | "failed";

export function FilmPlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>("poster");

  const play = () => {
    const element = video.current;
    if (!element) return;
    if (state === "failed") element.load();
    setState("playing");
    element.focus();
    element.play().catch((error: unknown) => {
      // A pause during loading also rejects; only a film that cannot play has failed.
      if (error instanceof DOMException && error.name === "NotSupportedError") setState("failed");
      else if (element.paused) setState("poster");
    });
  };

  return (
    <div className="lp-film" data-state={state}>
      <video
        ref={video}
        src="/film/tray-order.mp4"
        poster="/film/tray-order-poster.webp"
        width={1920}
        height={1080}
        preload="none"
        playsInline
        muted
        controls={state === "playing"}
        tabIndex={state === "playing" ? 0 : -1}
        aria-label="Silent film of one order moving through Tray"
        aria-describedby="film-summary"
        onError={() => setState("failed")}
      />
      {state === "poster" ? (
        <button type="button" className="lp-film-play" onClick={play}>
          <span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3.5L20.5 12L6 20.5Z" fill="currentColor" />
            </svg>
            Play film
          </span>
        </button>
      ) : null}
      {state === "failed" ? (
        <div className="lp-film-failed" role="alert">
          <p>The film did not load. The same order is described in words on this page.</p>
          <button type="button" className="lp-button lp-button-plain" onClick={play}>
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
