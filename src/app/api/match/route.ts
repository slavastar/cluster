import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildVector, ParticipantVector } from "@/lib/embedding";
import { matchParticipants, MatchingStrategy } from "@/lib/matching";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { eventId, manualGroups } = body;

    if (!eventId) {
      return NextResponse.json({ error: "eventId is required" }, { status: 400 });
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        questions: { orderBy: { order: "asc" } },
        participants: { include: { answers: true } },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    if (event.participants.length === 0) {
      return NextResponse.json({ error: "No participants to match" }, { status: 400 });
    }

    let groupsToSave: Array<{ name: string; memberIds: string[] }>;

    if (manualGroups && Array.isArray(manualGroups) && manualGroups.length > 0) {
      // Manual groups from lasso tool
      groupsToSave = manualGroups.map((g: { name: string; members: string[] }) => ({
        name: g.name,
        memberIds: g.members,
      }));
    } else {
      // Auto matching
      const questionMeta = event.questions.map((q) => ({
        id: q.id,
        type: q.type as "text" | "single_select" | "multi_select" | "slider",
        options: (() => {
          try {
            const parsed = JSON.parse(q.options);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })(),
        weight: q.weight,
      }));

      const participantVectors: ParticipantVector[] = event.participants.map((participant) => ({
        participantId: participant.id,
        vector: buildVector(participant.answers, questionMeta),
      }));

      const matched = matchParticipants(
        participantVectors,
        event.groupSize,
        event.matchingStrategy as MatchingStrategy,
      );

      groupsToSave = matched.map((group) => ({
        name: group.name,
        memberIds: group.members,
      }));
    }

    // Delete existing groups and save new ones
    await prisma.$transaction(async (tx) => {
      await tx.groupMember.deleteMany({
        where: { group: { eventId } },
      });
      await tx.group.deleteMany({
        where: { eventId },
      });

      for (const group of groupsToSave) {
        await tx.group.create({
          data: {
            eventId,
            name: group.name,
            members: {
              create: group.memberIds.map((pid) => ({ participantId: pid })),
            },
          },
        });
      }

      await tx.event.update({
        where: { id: eventId },
        data: { status: "completed" },
      });
    });

    const savedGroups = await prisma.group.findMany({
      where: { eventId },
      include: {
        members: { include: { participant: true } },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(savedGroups);
  } catch (error) {
    console.error("Failed to run matching:", error);
    return NextResponse.json({ error: "Failed to run matching" }, { status: 500 });
  }
}
