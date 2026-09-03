import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  idParamSchema,
  usageTrackingSchema
} from "../../../../../lib/api-schemas";
import { trackKnowledgeUsage } from "../../../../../lib/knowledge-service";

export const runtime = "nodejs";

type IdRouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: NextRequest, context: IdRouteContext) {
  try {
    const { id } = idParamSchema.parse(await context.params);
    const payload = usageTrackingSchema.parse(await request.json());
    const item = await trackKnowledgeUsage(
      id,
      payload.event_type || "view",
      payload.query || ""
    );
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const message = error instanceof Error ? error.message : "记录失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
