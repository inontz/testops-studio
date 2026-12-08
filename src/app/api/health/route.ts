import { NextResponse } from "next/server";

/**
 * Liveness endpoint for the Docker HEALTHCHECK and the deploy health gate.
 * Intentionally independent of the docker host: the SSH-dependent check lives
 * at /api/real-run/health and must not fail the container just because the
 * docker VM is briefly unreachable.
 */
export async function GET() {
  return NextResponse.json({ ok: true });
}
