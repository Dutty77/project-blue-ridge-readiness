"use client";

import { useLists } from "@/components/bundle";
import { useAdditions } from "@/components/add-view";

export function AddedPrint() {
  const { meta } = useLists();
  const { rows } = useAdditions();
  const mine = (rows ?? []).filter((r) => r.status !== "matched");
  const blanks = Math.max(25, 30 - mine.length);
  return (
    <div className="added-print">
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <button type="button" className="print-btn" onClick={() => window.print()}>
          Print this page
        </button>
        <span className="text-base">Black on white. Your added items, then blank lines to write in.</span>
      </div>
      <h1 className="font-display text-4xl">Added items</h1>
      <p className="text-lg">
        Project Blue Ridge Readiness · {meta.name} · {meta.place}
      </p>
      <table className="mt-4 w-full border-collapse text-lg">
        <thead>
          <tr>
            <th className="border-2 border-black px-2 py-1 text-left">Item</th>
            <th className="w-24 border-2 border-black px-2 py-1 text-left">Qty</th>
            <th className="w-32 border-2 border-black px-2 py-1 text-left">Date</th>
            <th className="w-20 border-2 border-black px-2 py-1 text-left">Have</th>
          </tr>
        </thead>
        <tbody>
          {mine.map((r) => (
            <tr key={r.id}>
              <td className="border border-black px-2 py-2">{r.name || "Photo item (to sort)"}</td>
              <td className="border border-black px-2 py-2">
                {r.qty} {r.unit}
              </td>
              <td className="border border-black px-2 py-2">{new Date(r.at).toLocaleDateString("en-US")}</td>
              <td className="border border-black px-2 py-2">☐</td>
            </tr>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <tr key={`b${i}`}>
              <td className="h-10 border border-black px-2" />
              <td className="border border-black px-2" />
              <td className="border border-black px-2" />
              <td className="border border-black px-2">☐</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
