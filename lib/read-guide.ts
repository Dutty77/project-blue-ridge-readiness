import { readFileSync } from "fs";
import path from "path";

export function readGuide(name: string): string {
  return readFileSync(path.join(process.cwd(), "data", name), "utf8");
}

export function markdownSection(source: string, heading: string): string {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.startsWith(heading));
  if (start < 0) return source;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (lines[i].startsWith("## ")) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}
