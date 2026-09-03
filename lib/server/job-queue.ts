import { randomUUID } from "node:crypto";

export type ServerJobStatus = "queued" | "running" | "completed" | "failed";

export type ServerJob<T = unknown> = {
  id: string;
  kind: string;
  status: ServerJobStatus;
  created_at: string;
  updated_at: string;
  result: T | null;
  error: string | null;
};

const jobs = new Map<string, ServerJob>();

function nowIso() {
  return new Date().toISOString();
}

function updateJob<T>(
  jobId: string,
  patch: Partial<Pick<ServerJob<T>, "status" | "result" | "error">>
) {
  const current = jobs.get(jobId);
  if (!current) return;
  jobs.set(jobId, {
    ...current,
    ...patch,
    updated_at: nowIso()
  });
}

export function getServerJob(jobId: string): ServerJob | null {
  return jobs.get(jobId) || null;
}

export function listServerJobs(kind?: string): ServerJob[] {
  return [...jobs.values()]
    .filter((job) => (kind ? job.kind === kind : true))
    .sort((left, right) => right.created_at.localeCompare(left.created_at));
}

export function startServerJob<T>(
  kind: string,
  handler: () => Promise<T>
): ServerJob<T> {
  const timestamp = nowIso();
  const jobId = randomUUID();
  const job: ServerJob<T> = {
    id: jobId,
    kind,
    status: "queued",
    created_at: timestamp,
    updated_at: timestamp,
    result: null,
    error: null
  };

  jobs.set(jobId, job);

  void Promise.resolve()
    .then(() => {
      updateJob<T>(jobId, { status: "running" });
      return handler();
    })
    .then((result) => {
      updateJob<T>(jobId, {
        status: "completed",
        result,
        error: null
      });
    })
    .catch((error: unknown) => {
      updateJob<T>(jobId, {
        status: "failed",
        error: error instanceof Error ? error.message : "任务执行失败"
      });
    });

  return job;
}
