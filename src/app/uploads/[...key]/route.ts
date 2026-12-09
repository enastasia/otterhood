import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOADS_DIR } from "@/server/storage/storage";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
};
export const dynamic = "force-dynamic";

const SEGMENT = /^[a-z0-9-]+(\.(jpg|png))?$/;

export async function GET(
  _req: Request,
  ctx: RouteContext<"/uploads/[...key]">,
) {
  const { key } = await ctx.params;
  if (key.length !== 2 || !key.every((s) => SEGMENT.test(s))) {
    return new Response("Not found", { status: 404 });
  }
  const file = path.join(LOCAL_UPLOADS_DIR, ...key);
  try {
    const body = await readFile(file);
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
