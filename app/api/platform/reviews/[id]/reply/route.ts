import { rejectUnlessAgent } from "../../../../../../lib/auth.ts";
import { getDb } from "../../../../../../lib/db.ts";
import { addReply } from "../../../../../../lib/platform.ts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = rejectUnlessAgent(req);
  if (denied) return denied;
  const body = await req.json().catch(() => null);
  if (typeof body?.reply !== "string" || !body.reply.trim())
    return Response.json({ error: "reply is required" }, { status: 400 });

  switch (addReply(getDb(), (await params).id, body.reply)) {
    case "posted":
      return Response.json({ ok: true });
    case "already-replied":
      return Response.json({ error: "This review already has a reply" }, { status: 409 });
    case "not-found":
      return Response.json({ error: "Review not found" }, { status: 404 });
  }
}
