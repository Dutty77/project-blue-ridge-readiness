"use client";

import { useEffect, useState } from "react";
import { useLists } from "@/components/bundle";

async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  return blob ?? file;
}

export default function PantryPhotosPage() {
  const { meta } = useLists();
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<Array<{ id: string; note: string; status: string; by: string; at: number }>>([]);
  const [message, setMessage] = useState("");

  async function refresh() {
    const response = await fetch(`/api/households/${meta.id}/photos`, { credentials: "include" });
    if (!response.ok) return;
    const body = await response.json();
    setPhotos(
      (body.photos as Array<(typeof photos)[number] & { itemKey: string | null }>).filter(
        (photo) => !photo.itemKey,
      ),
    );
  }

  useEffect(() => {
    void refresh();
  }, [meta.id]);

  async function send(list: FileList | null) {
    if (!list) return;
    setMessage("Saving…");
    for (const file of Array.from(list)) {
      const blob = await compress(file);
      const form = new FormData();
      form.set("file", blob, "shelf.jpg");
      form.set("note", note);
      await fetch(`/api/households/${meta.id}/photos`, { method: "POST", credentials: "include", body: form });
    }
    setMessage("Saved. These are pending review.");
    await refresh();
  }

  return (
    <div>
      <h1 className="font-display text-5xl">Upload pantry photos</h1>
      <p className="mt-2 text-lg">
        Shelves, cellars, or a pile of cans that are not tied to one line on the list. You can take
        several.
      </p>
      <label className="mt-4 block text-lg">
        Note
        <textarea className="field mt-1 min-h-20" value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <label className="print-btn mt-4">
        Snap shelves
        <input className="sr-only" type="file" accept="image/*" capture="environment" multiple onChange={(event) => void send(event.target.files)} />
      </label>
      <label className="ml-2 inline-flex min-h-12 items-center border-2 border-[var(--ink)] px-3 font-semibold">
        Gallery
        <input className="sr-only" type="file" accept="image/*" multiple onChange={(event) => void send(event.target.files)} />
      </label>
      {message ? <p className="mt-3 text-lg">{message}</p> : null}
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.id} className="sign-panel p-2">
            <img src={`/api/households/${meta.id}/photos/${photo.id}`} alt="" className="h-36 w-full object-cover" />
            <p className="mt-2 text-base">{photo.note || "No note"}</p>
            <p className="text-base">{photo.status} · {photo.by}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
