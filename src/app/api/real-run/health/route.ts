import { NextResponse } from "next/server";
import { healthCheck } from "@/server/real-runs";

export async function GET() {
  const health = await healthCheck();
  return NextResponse.json(health);
}
