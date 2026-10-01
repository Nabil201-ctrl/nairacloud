import { NextResponse } from "next/server";
import { z } from "zod";
import { getWaitlistCollection } from "@/lib/mongo";
import { sendWaitlistConfirmation } from "@/lib/email";

const bodySchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  name: z.string().trim().max(80).optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();

    // Bot filled the honeypot — pretend success without writing
    if (typeof json?.company === "string" && json.company.trim().length > 0) {
      return NextResponse.json({
        ok: true,
        alreadyJoined: false,
        position: 1,
        message: "You're on the list.",
      });
    }

    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid input" },
        { status: 400 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const name = parsed.data.name?.trim() || undefined;
    const col = await getWaitlistCollection();

    const existing = await col.findOne({ email });
    if (existing) {
      const position = await col.countDocuments({
        createdAt: { $lte: existing.createdAt },
      });
      return NextResponse.json({
        ok: true,
        alreadyJoined: true,
        position,
        message: "You're already on the list.",
      });
    }

    await col.insertOne({
      email,
      name,
      source: "waitlist-landing",
      userAgent: req.headers.get("user-agent") ?? undefined,
      createdAt: new Date(),
    });

    const position = await col.countDocuments();

    // Send confirmation email (non-blocking)
    sendWaitlistConfirmation(email, name, position).catch((err) =>
      console.error("waitlist email failed", err)
    );

    return NextResponse.json({
      ok: true,
      alreadyJoined: false,
      position,
      message: "You're on the list.",
    });
  } catch (err) {
    console.error("waitlist signup failed", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key");
  if (!process.env.WAITLIST_ADMIN_KEY || key !== process.env.WAITLIST_ADMIN_KEY) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const col = await getWaitlistCollection();
    const entries = await col
      .find({}, { projection: { _id: 0, email: 1, name: 1, createdAt: 1 } })
      .sort({ createdAt: -1 })
      .limit(5000)
      .toArray();
    return NextResponse.json({ count: entries.length, entries });
  } catch (err) {
    console.error("waitlist list failed", err);
    return NextResponse.json({ error: "Failed to load waitlist" }, { status: 500 });
  }
}
