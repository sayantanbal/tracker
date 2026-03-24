import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Local no-op proxy so tracker app doesn't resolve parent project's proxy.ts
export function proxy(_request: NextRequest) {
  return NextResponse.next();
}
