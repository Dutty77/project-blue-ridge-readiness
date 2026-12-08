"use client";

import { useEffect } from "react";
// Installs the offline fetch layer (IndexedDB cache + outbox) as soon as page code loads.
import "@/lib/offline/net";

export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
