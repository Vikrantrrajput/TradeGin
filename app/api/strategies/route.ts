import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const strategies = await prisma.strategy.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, strategies });
  } catch (err: any) {
    console.error("Public strategies fetch error:", err);
    return NextResponse.json({ success: true, strategies: [] });
  }
}

