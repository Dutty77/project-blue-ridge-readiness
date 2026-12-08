import type { Metadata } from "next";
import { MacroPreview } from "@/components/macro-preview";

export const metadata: Metadata = {
  title: "Inventory preview · Project Blue Ridge Readiness",
  robots: { index: false, follow: false },
};

export default function MacroPreviewPage() {
  return <MacroPreview />;
}
