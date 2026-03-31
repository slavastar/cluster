import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(request: NextRequest) {
  try {
    const { participantId, groupId } = await request.json();

    if (!participantId || !groupId) {
      return NextResponse.json({ error: "participantId and groupId required" }, { status: 400 });
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OpenAI API key not configured" }, { status: 500 });
    }

    // Fetch participant with answers
    const participant = await prisma.participant.findUnique({
      where: { id: participantId },
      include: {
        answers: {
          include: { question: true },
        },
      },
    });

    if (!participant) {
      return NextResponse.json({ error: "Participant not found" }, { status: 404 });
    }

    // Fetch group with all members and their answers
    const group = await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        event: true,
        members: {
          include: {
            participant: {
              include: {
                answers: {
                  include: { question: true },
                },
              },
            },
          },
        },
      },
    });

    if (!group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    // Build profile summary for the participant
    const participantProfile = participant.answers.map((a) => {
      let displayValue: string;
      try {
        const parsed = JSON.parse(a.value);
        displayValue = Array.isArray(parsed) ? parsed.join(", ") : String(parsed);
      } catch {
        displayValue = a.value;
      }
      return `${a.question.label}: ${displayValue}`;
    }).join("\n");

    // Build summaries of other group members
    const otherMembers = group.members
      .filter((m) => m.participantId !== participantId)
      .map((m) => {
        const answers = m.participant.answers.map((a) => {
          let displayValue: string;
          try {
            const parsed = JSON.parse(a.value);
            displayValue = Array.isArray(parsed) ? parsed.join(", ") : String(parsed);
          } catch {
            displayValue = a.value;
          }
          return `${a.question.label}: ${displayValue}`;
        }).join("; ");
        return `- ${m.participant.name}: ${answers}`;
      }).join("\n");

    const prompt = `You are analyzing team composition for the event "${group.event.name}".

The matching strategy used was: "${group.event.matchingStrategy}".

Here is the profile of ${participant.name}:
${participantProfile}

Here are the other members of "${group.name}":
${otherMembers}

In 2-3 concise sentences, explain why ${participant.name} is a great fit for this specific group. Focus on what unique value they bring and how their skills/preferences complement the other members. Be specific and reference their actual answers.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 200,
      temperature: 0.7,
    });

    const explanation = completion.choices[0]?.message?.content || "Could not generate explanation.";

    return NextResponse.json({ explanation });
  } catch (error) {
    console.error("Failed to generate explanation:", error);
    return NextResponse.json({ error: "Failed to generate explanation" }, { status: 500 });
  }
}
