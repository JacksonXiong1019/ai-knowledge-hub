import { NextResponse } from "next/server";
import { getServerJob } from "../../../../lib/server/job-queue";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getServerJob(id);

  if (!job) {
    return NextResponse.json(
      { ok: false, error: "任务不存在或已过期" },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, job });
}
