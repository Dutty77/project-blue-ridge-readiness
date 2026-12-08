import { Guide } from "@/components/guide";
import { readGuide } from "@/lib/read-guide";

export default function StoresPage() {
  return <Guide source={readGuide("stores.md")} />;
}
