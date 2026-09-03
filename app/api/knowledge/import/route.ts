import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { knowledgeImportSchema } from "../../../../lib/api-schemas";
import {
  createKnowledge,
  importKnowledgePreview
} from "../../../../lib/knowledge-service";
import { startServerJob } from "../../../../lib/server/job-queue";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const payload = knowledgeImportSchema.parse(await request.json());

    if (payload.async) {
      const job = startServerJob("knowledge-import", async () => {
        const preview = await importKnowledgePreview(
          payload.file_name,
          payload.encoded_content
        );
        if (!payload.commit) {
          return { preview, item: null };
        }

        const item = await createKnowledge(preview);
        return { preview, item };
      });

      return NextResponse.json(
        {
          ok: true,
          async: true,
          job
        },
        { status: 202 }
      );
    }

    const preview = await importKnowledgePreview(
      payload.file_name,
      payload.encoded_content
    );
    if (payload.commit) {
      const item = await createKnowledge(preview);
      return NextResponse.json({ ok: true, preview, item }, { status: 201 });
    }

    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    const message = error instanceof Error ? error.message : "导入失败";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
