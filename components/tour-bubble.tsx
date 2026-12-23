"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { PREMIUM_WALKTHROUGH } from "@/lib/site-videos";

type Phase = "closed" | "open" | "offer";

export function TourBubble() {
  const [phase, setPhase] = useState<Phase>("closed");
  const [needsPlay, setNeedsPlay] = useState(true);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const openTour = useCallback(() => {
    setNeedsPlay(true);
    setPhase("open");
  }, []);

  useEffect(() => {
    const w = window as Window & { __pbrSplashDone?: boolean };
    const start = () => {
      let already = false;
      try {
        already = sessionStorage.getItem("pbr_tour_auto") === "1";
      } catch {
        already = false;
      }
      if (already) return;
      try {
        sessionStorage.setItem("pbr_tour_auto", "1");
      } catch {
        /* The tour can still open from the button. */
      }
      openTour();
    };
    if (w.__pbrSplashDone) start();
    else window.addEventListener("pbr:splash-done", start, { once: true });
    const onOpen = () => openTour();
    window.addEventListener("pbr:tour-open", onOpen);
    return () => {
      window.removeEventListener("pbr:splash-done", start);
      window.removeEventListener("pbr:tour-open", onOpen);
    };
  }, [openTour]);

  useEffect(() => {
    if (phase === "closed") return;
    closeRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setPhase(phase === "open" ? "offer" : "closed");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [phase]);

  function closeAll() {
    videoRef.current?.pause();
    setPhase("closed");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, consent }),
      });
      const body = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
      if (!response.ok || !body.code) {
        setError(body.error || "Could not save that email. Try again.");
        return;
      }
      setCode(body.code);
    } catch {
      setError("Could not save that email. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {phase === "closed" ? (
        <button type="button" className="tour-fab" onClick={openTour}>
          Watch the tour
        </button>
      ) : null}
      {phase !== "closed" ? (
        <div
          className="howto-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              if (phase === "open") setPhase("offer");
              else closeAll();
            }
          }}
        >
          <div
            className="howto-modal tour-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-title"
            ref={dialogRef}
          >
            <div className="howto-head">
              <h2 id="tour-title">
                {phase === "offer" ? "Your 15% code" : PREMIUM_WALKTHROUGH.title}{" "}
                {phase === "open" ? <span>· {PREMIUM_WALKTHROUGH.lengthLabel}</span> : null}
              </h2>
              <button
                type="button"
                ref={closeRef}
                className="howto-x"
                onClick={() => (phase === "open" ? setPhase("offer") : closeAll())}
                aria-label={phase === "open" ? "Skip to the 15% offer" : "Close the tour"}
              >
                ×
              </button>
            </div>
            {phase === "open" ? (
              <>
                <div className="howto-stage tour-stage">
                  <video
                    ref={videoRef}
                    className="howto-video tour-video"
                    controls
                    playsInline
                    preload="metadata"
                    poster={PREMIUM_WALKTHROUGH.poster}
                    aria-label="Premium walkthrough of Project Blue Ridge Readiness"
                    onPlay={() => setNeedsPlay(false)}
                    onEnded={() => setPhase("offer")}
                  >
                    <source src={PREMIUM_WALKTHROUGH.src} type="video/mp4" />
                    <track
                      kind="captions"
                      src={PREMIUM_WALKTHROUGH.captions}
                      srcLang="en"
                      label="English"
                      default
                    />
                    Your browser does not support the tour video.
                  </video>
                  {needsPlay ? (
                    <button
                      type="button"
                      className="howto-bigplay"
                      aria-label="Play the Premium tour"
                      onClick={() => {
                        const video = videoRef.current;
                        if (!video) return;
                        video.muted = false;
                        void video.play().then(() => setNeedsPlay(false)).catch(() => undefined);
                      }}
                    >
                      <span className="howto-bigplay-icon" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <p className="howto-note">
                  A Premium walkthrough of the whole household plan. Press play when you are ready.
                </p>
              </>
            ) : (
              <div className="tour-offer">
                {code ? (
                  <>
                    <p className="tour-offer-lead">Your 15% code is ready. No account was created.</p>
                    <p className="tour-code" aria-live="polite">
                      {code}
                    </p>
                    <p>Keep this code for when you join. We saved your email so we can send notes later.</p>
                  </>
                ) : (
                  <>
                    <p className="tour-offer-lead">
                      Like what you saw? Leave your email for 15% off when you join. We will use it
                      only to send the code and later notes. This does not create an account.
                    </p>
                    <form className="tour-form" onSubmit={(event) => void onSubmit(event)}>
                      <label htmlFor="tour-email">Email</label>
                      <input
                        id="tour-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                      />
                      <label className="tour-consent">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(event) => setConsent(event.target.checked)}
                        />
                        Email me the 15% code and occasional notes from Project Blue Ridge Readiness.
                      </label>
                      {error ? <p className="tour-error">{error}</p> : null}
                      <button type="submit" className="print-btn" disabled={saving}>
                        {saving ? "Saving…" : "Get my 15% code"}
                      </button>
                    </form>
                  </>
                )}
                <div className="tour-offer-actions">
                  <Link className="print-btn sage" href="/h/demo" onClick={closeAll}>
                    Look around the sample
                  </Link>
                  <a
                    className="print-btn"
                    href="#plans"
                    onClick={() => {
                      closeAll();
                    }}
                  >
                    Pick a plan
                  </a>
                  <button type="button" className="howto-link" onClick={closeAll}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

export function openTour() {
  window.dispatchEvent(new Event("pbr:tour-open"));
}
