import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const OLD = new Set(["/week", "/inventory", "/dog", "/stores", "/meals", "/storage"]);

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (OLD.has(path)) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}
