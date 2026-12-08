import { InventoryView } from "@/components/inventory-view";
import { HealthProfileNote } from "@/components/health-profile-note";

export default async function HealthPage({ params }: { params: Promise<{ id: string }> }) {
  await params;
  return (
    <>
      <InventoryView initialTab="health" />
      <HealthProfileNote />
    </>
  );
}
