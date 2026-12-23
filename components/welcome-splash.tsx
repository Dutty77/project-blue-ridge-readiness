"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

const SEEN_KEY = "pbr_splash_seen";

function markSplashDone() {
  const w = window as Window & { __pbrSplashDone?: boolean };
  if (w.__pbrSplashDone) return;
  w.__pbrSplashDone = true;
  try {
    sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* Private mode can block storage. */
  }
  window.dispatchEvent(new Event("pbr:splash-done"));
}

export function WelcomeSplash() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [reduced, setReduced] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const force = params.get("splash") === "1";
    let seen = false;
    try {
      seen = !!sessionStorage.getItem(SEEN_KEY);
    } catch {
      seen = false;
    }
    if (!force && seen) {
      markSplashDone();
      return;
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduce ? 2200 : 3800;
    const leaveMs = reduce ? 220 : 520;
    const startTimer = window.setTimeout(() => {
      setReduced(reduce);
      setVisible(true);
    }, 0);
    const leaveTimer = window.setTimeout(() => setLeaving(true), hold);
    const doneTimer = window.setTimeout(() => {
      setVisible(false);
      markSplashDone();
    }, hold + leaveMs);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  useEffect(() => {
    if (!visible || reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const glyphs = "0123456789·+°NWES";
    let frame = 0;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.font = "11px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      const cols = Math.ceil(w / 18);
      const rows = Math.ceil(h / 18);
      for (let i = 0; i < cols * rows; i += 1) {
        const x = (i % cols) * 18 + 9;
        const y = Math.floor(i / cols) * 18 + 9;
        const glow = Math.random();
        ctx.fillStyle = glow > 0.97 ? "rgba(120,180,255,0.9)" : "rgba(150,176,206,0.16)";
        ctx.fillText(glyphs[Math.floor(Math.random() * glyphs.length)] ?? "0", x, y);
      }
      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
  }, [visible, reduced]);

  function skip() {
    setLeaving(true);
    window.setTimeout(() => {
      setVisible(false);
      markSplashDone();
    }, 280);
  }

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`pbr-splash${leaving ? " leaving" : ""}${reduced ? " reduced" : ""}`}
      role="presentation"
      onClick={skip}
    >
      {reduced ? <div className="ps-static" /> : <canvas ref={canvasRef} aria-hidden="true" />}
      <div className="ps-center">
        <Image
          className="ps-logo"
          src="/brand/pbr-shield-128.webp"
          alt=""
          width={128}
          height={128}
          priority
        />
        <p className="ps-name">
          <span className="ps-line">Welcome to</span>
          <span className="ps-line ps-brand">Project Blue Ridge Readiness</span>
        </p>
      </div>
      <p className="ps-skip">Click or press Esc to skip</p>
    </div>
  );
}
