import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const group = await prisma.group.findUnique({
      where: { id },
      include: {
        event: {
          include: {
            questions: { orderBy: { order: "asc" } },
          },
        },
        members: {
          include: {
            participant: {
              include: {
                answers: true,
              },
            },
          },
        },
      },
    });

    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    // Build score breakdown per question
    const questions = group.event.questions;
    const members = group.members.map((m) => m.participant);

    const breakdown = questions.map((q) => {
      const answersByMember = members.map((member) => {
        const answer = member.answers.find((a) => a.questionId === q.id);
        let displayValue: string = "—";
        let rawValue: unknown = null;

        if (answer) {
          try {
            rawValue = JSON.parse(answer.value);
            displayValue = Array.isArray(rawValue)
              ? (rawValue as string[]).join(", ")
              : String(rawValue);
          } catch {
            displayValue = answer.value;
            rawValue = answer.value;
          }
        }

        return {
          participantId: member.id,
          name: member.name,
          value: displayValue,
          rawValue,
        };
      });

      // Compute diversity score for this question
      let diversity = 0;
      if (q.type === "single_select" || q.type === "multi_select") {
        const uniqueValues = new Set(answersByMember.map((a) => a.value));
        diversity = Math.round((uniqueValues.size / Math.max(1, answersByMember.length)) * 100);
      } else if (q.type === "slider") {
        const nums = answersByMember
          .map((a) => (typeof a.rawValue === "number" ? a.rawValue : 0))
          .filter((n) => !isNaN(n));
        if (nums.length > 1) {
          const mean = nums.reduce((s, n) => s + n, 0) / nums.length;
          const variance = nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length;
          const stdDev = Math.sqrt(variance);
          diversity = Math.round(Math.min(100, (stdDev / 50) * 100));
        }
      }

      return {
        questionId: q.id,
        label: q.label,
        type: q.type,
        weight: q.weight,
        diversity,
        answers: answersByMember,
      };
    });

    return NextResponse.json({
      id: group.id,
      name: group.name,
      memberCount: members.length,
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        avatarUrl: m.avatarUrl,
      })),
      breakdown,
    });
  } catch (error) {
    console.error("Failed to fetch group details:", error);
    return NextResponse.json({ error: "Failed to fetch group details" }, { status: 500 });
  }
}
