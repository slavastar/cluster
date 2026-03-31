import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { eventId, name, email, avatarUrl, answers } = body;

    if (!eventId || !name) {
      return NextResponse.json(
        { error: "eventId and name are required" },
        { status: 400 }
      );
    }

    const participant = await prisma.$transaction(async (tx) => {
      const created = await tx.participant.create({
        data: {
          eventId,
          name,
          email: email ?? null,
          avatarUrl: avatarUrl ?? null,
          answers:
            answers && Array.isArray(answers)
              ? {
                  create: answers.map(
                    (a: { questionId: string; value: string }) => ({
                      questionId: a.questionId,
                      value: a.value,
                    })
                  ),
                }
              : undefined,
        },
        include: {
          answers: true,
        },
      });

      return created;
    });

    return NextResponse.json(participant, { status: 201 });
  } catch (error) {
    console.error("Failed to create participant:", error);
    return NextResponse.json(
      { error: "Failed to create participant" },
      { status: 500 }
    );
  }
}
