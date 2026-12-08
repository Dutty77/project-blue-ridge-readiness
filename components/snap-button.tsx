"use client";

import { useEffect, useState } from "react";
import { useProgress } from "@/components/progress-provider";
import { featureUnlocked } from "@/lib/pricing";
import { compressPhoto } from "@/lib/compress-photo";

type Photo = {
  id: string;
  status: string;
  by: string;
  at: number;
  quantity: string;
  reviewNote: string;
};

export function SnapButton({ itemKey }: { itemKey: string }) {
  const { user } = useProgress();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const householdId = user?.householdId;

  async function refresh() {
    if (!householdId) return;
    const response = await fetch(
      `/api/households/${householdId}/photos?itemKey=${encodeURIComponent(itemKey)}`,
      { credentials: "include" },
    );
    if (!response.ok) return;
    const body = (await response.json()) as { photos: Photo[] };
    setPhotos(body.photos);
  }

  useEffect(() => {
    void refresh();
  }, [householdId, itemKey]);

  async function send(file: File | undefined) {
    if (!file || !householdId) return;
    setBusy(true);
    setError("");
    try {
      const blob = await compressPhoto(file);
      const form = new FormData();
      form.set("file", blob, "snap.jpg");
      form.set("itemKey", itemKey);
      form.set("quantity", quantity);
      form.set("note", note);
      const response = await fetch(`/api/households/${householdId}/photos`, {
        method: "POST",
        credentials: "include",
        body: form,
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        setError(body.error ?? "The photo did not save.");
      } else {
        setNote("");
        await refresh();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "The photo did not save.");
    } finally {
      setBusy(false);
    }
  }

  const pending = photos.some((photo) => photo.status === "pending");
  const confirmed = photos.some((photo) => photo.status === "confirmed");

  return (
    <div className="no-print mt-3">
      {pending ? (
        <p className="text-base font-semibold">Covered by photo, pending review.</p>
      ) : null}
      {confirmed ? <p className="text-base font-semibold">A photo of this was confirmed.</p> : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {photos.map((photo) => (
          <a key={photo.id} href={`/api/households/${householdId}/photos/${photo.id}`} className="block">
            <img
              src={`/api/households/${householdId}/photos/${photo.id}`}
              alt=""
              className="h-16 w-16 rounded-[3px] border-2 border-[var(--taupe)] object-cover"
            />
          </a>
        ))}
      </div>
      {featureUnlocked(user?.tier, "photo-scan") ? <details className="snap-proof">
        <summary>Photo of this item (proof it is on the shelf)</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="print-btn sage cursor-pointer">
            Take photo
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(event) => void send(event.target.files?.[0])}
            />
          </label>
          <label className="print-btn alt cursor-pointer">
            Gallery
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => void send(event.target.files?.[0])}
            />
          </label>
        </div>
        <label className="mt-2 block text-base">
          How many, if you counted
          <input
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="field ml-2 !inline-block !w-24"
          />
        </label>
        <p className="mt-1 text-base text-[var(--ink-soft)]">Just bought it? Use I bought stuff at the top instead.</p>
      </details> : <p className="mt-2 text-base">Photo scanning is part of Premium. <a href="/upgrade">See plans</a></p>}
      {note ? null : null}
      {busy ? <p className="text-base">Saving the photo…</p> : null}
      {error ? <p className="text-base">{error}</p> : null}
      {photos[0] ? (
        <p className="text-base text-[var(--ink-soft)]">
          Latest photo by {photos[0].by} on {new Date(photos[0].at).toLocaleString()}
          {photos[0].quantity ? ` · quantity ${photos[0].quantity}` : ""}
          {photos[0].reviewNote ? ` · ${photos[0].reviewNote}` : ""}
        </p>
      ) : null}
    </div>
  );
}
