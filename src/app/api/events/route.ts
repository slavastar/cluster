import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const events = await prisma.event.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            participants: true,
            questions: true,
          },
        },
      },
    });

    return NextResponse.json(events);
  } catch (error) {
    console.error("Failed to fetch events:", error);
    return NextResponse.json(
      { error: "Failed to fetch events" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description, groupSize, matchingStrategy, questions } = body;

    if (!name || !questions || !Array.isArray(questions)) {
      return NextResponse.json(
        { error: "Name and questions are required" },
        { status: 400 }
      );
    }

    const randomSuffix = Math.random().toString(36).substring(2, 6);
    const slug =
      name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "") +
      "-" +
      randomSuffix;

    const event = await prisma.$transaction(async (tx) => {
      const created = await tx.event.create({
        data: {
          name,
          description: description ?? "",
          slug,
          groupSize: groupSize ?? 4,
          matchingStrategy: matchingStrategy ?? "balanced",
          questions: {
            create: questions.map(
              (q: {
                label: string;
                type: string;
                options?: string;
                weight?: number;
                order?: number;
              }) => ({
                label: q.label,
                type: q.type,
                options: q.options,
                weight: q.weight ?? 1.0,
                order: q.order ?? 0,
              })
            ),
          },
        },
        include: {
          questions: {
            orderBy: { order: "asc" },
          },
        },
      });

      return created;
    });

    return NextResponse.json(event, { status: 201 });
  } catch (error) {
    console.error("Failed to create event:", error);
    return NextResponse.json(
      { error: "Failed to create event" },
      { status: 500 }
    );
  }
}
