import { readFile, stat } from "node:fs/promises";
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

  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return NextResponse.json({ error: "not found" }, { status: 404 });

  const baseHeaders: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
  };

  // iOS Safari requires Range support for <video> playback
  const range = request.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m?.[1] ? parseInt(m[1], 10) : 0;
    const end = Math.min(m?.[2] ? parseInt(m[2], 10) : info.size - 1, info.size - 1);
    if (Number.isNaN(start) || start > end || start >= info.size) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${info.size}` },
      });
    }
    const buf = await readFile(file);
    const chunk = buf.subarray(start, end + 1);
    return new Response(new Uint8Array(chunk), {
      status: 206,
      headers: {
        ...baseHeaders,
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
        "Content-Length": String(chunk.length),
      },
    });
  }

  const buf = await readFile(file);
  return new Response(new Uint8Array(buf), {
    headers: { ...baseHeaders, "Content-Length": String(info.size) },
  });
}
