import { NextResponse } from "next/server";
import { reviSuggestions } from "@/lib/data";

// Revi's quick suggestions (lib/data reviSuggestions): the same list for every student, so it can be cached.
export async function GET() {
  return NextResponse.json({ items: await reviSuggestions() }, { headers: { "cache-control": "public, max-age=600, s-maxage=3600" } });
}
