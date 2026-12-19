import { NextRequest, NextResponse } from "next/server";
import { createRequest, listRequests } from "@/lib/db";
import { createRequestSchema } from "@/lib/validation";

export async function GET() {
  try {
    const requests = listRequests();
    return NextResponse.json({ requests }, { status: 200 });
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to load requests from database." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON body." },
      { status: 400 }
    );
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const created = createRequest(parsed.data);
    return NextResponse.json({ request: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to create request." },
      { status: 500 }
    );
  }
}
