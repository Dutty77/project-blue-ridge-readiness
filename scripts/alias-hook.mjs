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
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if ((specifier.startsWith(".") || specifier.startsWith("file:")) && !path.extname(specifier.split("?")[0])) {
      return nextResolve(`${specifier}.ts`, context);
    }
    throw err;
  }
}
