import { NextRequest, NextResponse } from "next/server";

/**
 * Same-origin proxy for the public pricing calculator.
 *
 * The browser should not need the API origin or a CORS allowance to ask for a
 * quote, so the Next route forwards the query to the control plane and passes
 * the envelope through unchanged.
 */
export async function GET(request: NextRequest) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000";
  const query = request.nextUrl.searchParams.toString();

  try {
    const response = await fetch(`${base}/v1/pricing/quote?${query}`, {
      cache: "no-store",
    });
    const body = await response.text();
    return new NextResponse(body, {
      status: response.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: { code: "PRICING_UNAVAILABLE", message: "Pricing service unavailable" } },
      { status: 502 },
    );
  }
}
