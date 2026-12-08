import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(new URL("..", import.meta.url).pathname);

export async function resolve(specifier, context, nextResolve) {
  let next = specifier;
  if (specifier.startsWith("@/")) {
    next = pathToFileURL(path.join(root, specifier.slice(2))).href;
  }
  try {
    return await nextResolve(next, context);
  } catch (err) {
    const base = next.startsWith("file:") ? next : next;
    if (!base.endsWith(".ts") && (base.startsWith("file:") || specifier.startsWith(".") || specifier.startsWith("@/"))) {
      try {
        return await nextResolve(base + ".ts", context);
      } catch {
        throw err;
      }
    }
    throw err;
  }
}
