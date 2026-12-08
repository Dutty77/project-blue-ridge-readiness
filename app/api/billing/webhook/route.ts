import { NextResponse } from "next/server";
import { applyStripeEvent, constructStripeEvent } from "@/lib/billing";

export async function POST(request: Request) {
  const raw = await request.text();
  try {
    const event = constructStripeEvent(raw, request.headers.get("stripe-signature"));
    await applyStripeEvent(event);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid webhook.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
  return NextResponse.json({ received: true });
}
