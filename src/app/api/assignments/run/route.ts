import { NextResponse } from "next/server";
import { executeAssignmentRun } from "@/lib/db";

export async function POST() {
  try {
    const result = executeAssignmentRun();
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("POST /api/assignments/run failed:", error);
    return NextResponse.json(
      { error: "Failed to run assignment." },
      { status: 500 }
    );
  }
}
