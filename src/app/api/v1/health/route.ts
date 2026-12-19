import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    data: {
      status: "ok",
      service: "hisaabflow",
      sprint: 0,
      timestamp: new Date().toISOString(),
    },
    error: null,
    meta: {
      version: "v1",
    },
  });
}
