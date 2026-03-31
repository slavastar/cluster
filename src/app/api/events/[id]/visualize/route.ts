import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildVector, projectToUMAP, ParticipantVector } from "@/lib/embedding";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const layout = request.nextUrl.searchParams.get("layout") || "grouped";

    const event = await prisma.event.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      include: {
        questions: {
          orderBy: { order: "asc" },
        },
        participants: {
          include: {
            answers: true,
          },
        },
        groups: {
          include: {
            members: {
              include: {
                participant: true,
              },
            },
          },
        },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    if (event.participants.length === 0) {
      return NextResponse.json({ participants: [], groups: event.groups });
    }

    // Parse question options from JSON strings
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

    // Build vectors for each participant
    const participantVectors: ParticipantVector[] = event.participants.map(
      (participant) => ({
        participantId: participant.id,
        vector: buildVector(participant.answers, questionMeta),
      })
    );

    // Project to 2D
    const projected = projectToUMAP(participantVectors);

    // Build position map
    const positionMap = new Map<string, { x: number; y: number }>();
    event.participants.forEach((participant, i) => {
      positionMap.set(participant.id, projected[i].position ?? { x: 0.5, y: 0.5 });
    });

    // If groups exist and layout is "grouped", rearrange positions so group members cluster together.
    // Each group gets a region of the canvas. Members are placed in a circle
    // around the group centroid with some spread.
    if (event.groups.length > 0 && layout === "grouped") {
      const numGroups = event.groups.length;

      // Arrange group centroids in a grid layout with good spacing
      const cols = Math.ceil(Math.sqrt(numGroups));
      const rows = Math.ceil(numGroups / cols);
      const margin = 0.08; // margin from edges
      const usable = 1 - 2 * margin;

      const groupCentroids: Array<{ x: number; y: number }> = [];
      for (let gi = 0; gi < numGroups; gi++) {
        const col = gi % cols;
        const row = Math.floor(gi / cols);
        groupCentroids.push({
          x: margin + (cols === 1 ? usable / 2 : (col / (cols - 1)) * usable),
          y: margin + (rows === 1 ? usable / 2 : (row / (rows - 1)) * usable),
        });
      }

      // For each group, place members in a circle around the centroid
      for (let gi = 0; gi < event.groups.length; gi++) {
        const group = event.groups[gi];
        const centroid = groupCentroids[gi];
        const members = group.members;
        const n = members.length;

        // Radius depends on number of members — enough to not overlap
        // Each node needs ~0.04 of space, arrange in a circle
        const radius = Math.min(0.12, Math.max(0.03, n * 0.012));

        for (let mi = 0; mi < n; mi++) {
          const angle = (2 * Math.PI * mi) / n - Math.PI / 2;
          // For small groups, shrink radius
          const r = n === 1 ? 0 : radius;
          const x = centroid.x + r * Math.cos(angle);
          const y = centroid.y + r * Math.sin(angle);
          positionMap.set(members[mi].participantId, {
            x: Math.max(0.02, Math.min(0.98, x)),
            y: Math.max(0.02, Math.min(0.98, y)),
          });
        }
      }

      // Place ungrouped participants in remaining space
      const groupedIds = new Set(
        event.groups.flatMap((g) => g.members.map((m) => m.participantId))
      );
      const ungrouped = event.participants.filter((p) => !groupedIds.has(p.id));
      if (ungrouped.length > 0) {
        // Place them along the bottom or in a corner
        ungrouped.forEach((p, i) => {
          const pos = positionMap.get(p.id);
          if (pos) {
            // Keep their original UMAP position but push to edges
            positionMap.set(p.id, {
              x: 0.05 + (i / ungrouped.length) * 0.9,
              y: 0.95,
            });
          }
        });
      }
    }

    // Build response
    const visualization = event.participants.map((participant) => ({
      participantId: participant.id,
      name: participant.name,
      avatarUrl: participant.avatarUrl,
      position: positionMap.get(participant.id) ?? { x: 0.5, y: 0.5 },
    }));

    return NextResponse.json({
      participants: visualization,
      groups: event.groups,
    });
  } catch (error) {
    console.error("Failed to generate visualization:", error);
    return NextResponse.json(
      { error: "Failed to generate visualization" },
      { status: 500 }
    );
  }
}
