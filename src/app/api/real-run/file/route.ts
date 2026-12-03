import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const JOBS_ROOT = path.resolve("/tmp/testops-runs");
const NAME_RE = /^[A-Za-z0-9._-]+$/;
const JOB_RE = /^[a-z0-9]{4,24}$/;

const TYPES: Record<string, string> = {
  ".webm": "video/webm",
  ".png": "image/png",
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const job = params.get("job") ?? "";
  const name = params.get("name") ?? "";
  if (!JOB_RE.test(job) || !NAME_RE.test(name)) {
    return NextResponse.json({ error: "bad params" }, { status: 400 });
  }
  // the resolved path must stay inside the jobs root
  const file = path.resolve(path.join(JOBS_ROOT, job, name));
  if (!file.startsWith(JOBS_ROOT + path.sep)) {
    return NextResponse.json({ error: "bad path" }, { status: 400 });
  }
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return NextResponse.json({ error: "bad type" }, { status: 400 });
  try {
    const buf = await readFile(file);
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": type, "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
