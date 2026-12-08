import { Suspense } from "react";
import { WeekView } from "@/components/week-view";

export default function WeekPage() {
  return (
    <Suspense fallback={<p className="text-lg">Opening the week…</p>}>
      <WeekView />
    </Suspense>
  );
}
