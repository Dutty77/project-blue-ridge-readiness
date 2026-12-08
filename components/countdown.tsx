"use client";

import { useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { PLAN_START, PLAN_WEEKS, nyToday, weekForDate } from "@/lib/dates";

const pad = (n: number, l: number) => String(n).padStart(l, "0");

/** Dark countdown boxes to the first Friday of the plan; after that, where you are in the 52 weeks. */
export function Countdown() {
  const { meta } = useLists();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const start = new Date(`${PLAN_START}T00:00:00-05:00`).getTime();
  const left = now === null ? null : Math.max(0, start - now);
  const secs = left === null ? 0 : Math.floor(left / 1000);
  const before = left === null || left > 0;
  const { week } = weekForDate(now === null ? "2026-12-04" : nyToday(new Date(now)));
  const boxes = before
    ? [
        [pad(Math.floor(secs / 86400), 3), "Days"],
        [pad(Math.floor((secs % 86400) / 3600), 2), "Hours"],
        [pad(Math.floor((secs % 3600) / 60), 2), "Minutes"],
        [pad(secs % 60, 2), "Seconds"],
      ]
    : [
        [pad(week, 2), "Week"],
        [pad(PLAN_WEEKS, 2), "Weeks in all"],
        [pad(Math.max(0, PLAN_WEEKS - week), 2), "Weeks left"],
        [`${Math.round((week / PLAN_WEEKS) * 100)}`, "Percent"],
      ];
  return (
    <div>
      <div className="count" role="timer" aria-label={before ? "Time until week 1 begins" : `Week ${week} of ${PLAN_WEEKS}`}>
        {boxes.map(([n, label]) => (
          <div className="cbox" key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <p className="goal">
        {before ? "Week 1 begins Friday, January 1, 2027" : `Week ${week} of ${PLAN_WEEKS}`}
        <small>{meta.name}: a little each week, 52 weeks.</small>
      </p>
    </div>
  );
}
