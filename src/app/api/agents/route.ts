import { NextResponse } from "next/server";
import { listAgentsWithLoad } from "@/lib/db";

export async function GET() {
  try {
    const agents = listAgentsWithLoad();
    return NextResponse.json({ agents }, { status: 200 });
  } catch (error) {
    console.error("GET /api/agents failed:", error);
    return NextResponse.json(
      { error: "Failed to load agents from database." },
      { status: 500 }
    );
  }
}
