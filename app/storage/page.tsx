import { Guide } from "@/components/guide";
import { SupplyList } from "@/components/supply-list";
import { markdownSection, readGuide } from "@/lib/read-guide";

export default function StoragePage() {
  const plan = readGuide("plan.md");
  return (
    <>
      <Guide source={markdownSection(plan, "## 4. How to store it")} />
      <SupplyList />
    </>
  );
}