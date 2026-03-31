import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

const FIRST_NAMES = [
  "Emma", "Liam", "Olivia", "Noah", "Ava", "Ethan", "Sophia", "Mason",
  "Isabella", "Logan", "Mia", "Lucas", "Charlotte", "Jackson", "Amelia",
  "Aiden", "Harper", "Sebastian", "Evelyn", "Mateo", "Aria", "Henry",
  "Ella", "Owen", "Chloe", "Alexander", "Luna", "James", "Penelope",
  "Benjamin", "Layla", "Jack", "Riley", "Daniel", "Zoey", "Michael",
  "Nora", "William", "Lily", "David", "Eleanor", "Joseph", "Hannah",
  "Carter", "Lillian", "Luke", "Addison", "Jayden", "Aubrey", "Dylan",
  "Ellie", "Gabriel", "Stella", "Anthony", "Natalie", "Isaac", "Zoe",
  "Leo", "Leah", "Theo", "Hazel", "Caleb", "Violet", "Ryan", "Aurora",
  "Nathan", "Savannah", "Thomas", "Audrey", "Eli", "Brooklyn", "Adrian",
  "Bella", "Joshua", "Claire", "Andrew", "Skylar", "Lincoln", "Lucy",
  "Max", "Paisley", "Samuel", "Anna", "Ian", "Caroline", "Nolan", "Genesis",
  "Christian", "Aaliyah", "Connor", "Kennedy", "Aaron", "Kinsley", "Robert",
  "Allison", "Charles", "Maya", "Miles", "Sarah", "Cooper", "Madelyn",
];

const LAST_NAMES = [
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller",
  "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez",
  "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin",
  "Lee", "Perez", "Thompson", "White", "Harris", "Sanchez", "Clark",
  "Ramirez", "Lewis", "Robinson", "Walker", "Young", "Allen", "King",
  "Wright", "Scott", "Torres", "Nguyen", "Hill", "Flores", "Green",
  "Adams", "Nelson", "Baker", "Hall", "Rivera", "Campbell", "Mitchell",
  "Carter", "Roberts",
];

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomSubset<T>(arr: T[], min: number, max: number): T[] {
  const count = min + Math.floor(Math.random() * (max - min + 1));
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const event = await prisma.event.findFirst({
      where: { OR: [{ id }, { slug: id }] },
      include: {
        questions: { orderBy: { order: "asc" } },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const count = 60;
    const usedNames = new Set<string>();
    const participants = [];

    for (let i = 0; i < count; i++) {
      let name = "";
      // Generate unique name
      do {
        name = `${randomItem(FIRST_NAMES)} ${randomItem(LAST_NAMES)}`;
      } while (usedNames.has(name));
      usedNames.add(name);

      // Generate random avatar URL using i.pravatar.cc (public avatar service)
      const avatarId = Math.floor(Math.random() * 70) + 1;
      const avatarUrl = `https://i.pravatar.cc/150?img=${avatarId}`;

      // Generate random answers for each question
      const answers = event.questions.map((q) => {
        let value: unknown;

        const type = q.type;
        if (type === "slider") {
          value = Math.floor(Math.random() * 101);
        } else if (type === "single_select") {
          try {
            const opts = JSON.parse(q.options);
            value = Array.isArray(opts) && opts.length > 0 ? randomItem(opts) : "";
          } catch {
            value = "";
          }
        } else if (type === "multi_select") {
          try {
            const opts = JSON.parse(q.options);
            value = Array.isArray(opts) && opts.length > 0 ? randomSubset(opts, 1, Math.min(3, opts.length)) : [];
          } catch {
            value = [];
          }
        } else {
          // text
          const textOptions = [
            "I love building products and solving problems.",
            "Passionate about design and user experience.",
            "Data-driven and analytical mindset.",
            "Full-stack developer looking to collaborate.",
            "Interested in AI and machine learning projects.",
            "Marketing background with growth hacking skills.",
            "Creative thinker who loves brainstorming.",
            "Experienced in project management and leadership.",
            "Looking to learn new technologies.",
            "Focused on mobile app development.",
          ];
          value = randomItem(textOptions);
        }

        return {
          questionId: q.id,
          value: JSON.stringify(value),
        };
      });

      participants.push({ name, avatarUrl, answers });
    }

    // Batch create all participants with answers
    for (const p of participants) {
      await prisma.participant.create({
        data: {
          eventId: event.id,
          name: p.name,
          avatarUrl: p.avatarUrl,
          answers: {
            create: p.answers,
          },
        },
      });
    }

    // Update event status to active
    await prisma.event.update({
      where: { id: event.id },
      data: { status: "active" },
    });

    return NextResponse.json({ added: count });
  } catch (error) {
    console.error("Failed to seed participants:", error);
    return NextResponse.json({ error: "Failed to seed participants" }, { status: 500 });
  }
}
