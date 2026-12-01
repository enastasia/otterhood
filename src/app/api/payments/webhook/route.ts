import { DomainError } from "@/server/errors";
import { handleWebhook } from "@/server/payments/webhook";

export async function POST(req: Request) {
  const raw = await req.text();
  try {
    const result = await handleWebhook(raw, req.headers.get("x-signature"));
    return Response.json({ result });
  } catch (err) {
    if (err instanceof DomainError && err.code === "INVALID_SIGNATURE") {
      return Response.json({ error: err.code }, { status: 401 });
    }
    if (err instanceof DomainError && err.code === "VALIDATION") {
      return Response.json({ error: err.code }, { status: 400 });
    }
    console.error(err);
    return Response.json({ error: "INTERNAL" }, { status: 500 });
  }
}
