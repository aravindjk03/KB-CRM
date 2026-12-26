import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static"; // read once, at build time

/** The full third-party licence texts, as the licences ask for. */
export async function GET() {
  const text = await readFile(path.join(process.cwd(), "THIRD-PARTY-NOTICES"), "utf8");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
