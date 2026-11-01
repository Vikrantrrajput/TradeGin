import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const articles = await prisma.article.findMany({
      where: { active: true },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ success: true, articles });
  } catch (err: any) {
    console.error("Public articles fetch error:", err);
    return NextResponse.json({ success: true, articles: [] });
  }
}

