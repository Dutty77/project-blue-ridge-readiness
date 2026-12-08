import path from "node:path";
import { pathToFileURL } from "node:url";

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    let rel = specifier.slice(2);
    if (!path.extname(rel)) rel += ".ts";
    return nextResolve(pathToFileURL(path.join(process.cwd(), rel)).href, context);
  }
  if (specifier === "next/server" || (specifier.startsWith("next/") && !path.extname(specifier))) {
    return nextResolve(`${specifier}.js`, context);
  }
  return nextResolve(specifier, context);
}
