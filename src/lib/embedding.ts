// ─── Types ───────────────────────────────────────────────────────────────────

export interface ParticipantVector {
  participantId: string;
  vector: number[];
  position?: { x: number; y: number };
}

export interface QuestionMeta {
  id: string;
  type: "text" | "single_select" | "multi_select" | "slider";
  options?: string[];
  weight: number;
}

export interface AnswerData {
  questionId: string;
  value: string; // JSON-encoded
}

// ─── Vector construction ─────────────────────────────────────────────────────

/**
 * Convert a participant's answers into a numerical feature vector.
 *
 * Encoding per question type:
 *  - slider:       normalize to [0, 1]
 *  - single_select: one-hot over options
 *  - multi_select:  multi-hot over options
 *  - text:          [wordCount / 100, avgWordLength / 20] (simple hash features)
 *
 * Every sub-vector is multiplied by the question's weight.
 */
export function buildVector(
  answers: AnswerData[],
  questions: QuestionMeta[],
): number[] {
  const answerMap = new Map<string, string>();
  for (const a of answers) {
    answerMap.set(a.questionId, a.value);
  }

  const parts: number[] = [];

  for (const q of questions) {
    const raw = answerMap.get(q.id);

    switch (q.type) {
      case "slider": {
        const val = raw !== undefined ? parseFloat(raw) : 0;
        // Assume slider values are already 0-100; normalise to [0, 1].
        parts.push((isNaN(val) ? 0 : val / 100) * q.weight);
        break;
      }

      case "single_select": {
        const options = q.options ?? [];
        const selected = raw !== undefined ? JSON.parse(raw) : "";
        for (const opt of options) {
          parts.push((opt === selected ? 1 : 0) * q.weight);
        }
        break;
      }

      case "multi_select": {
        const options = q.options ?? [];
        let selected: string[] = [];
        if (raw !== undefined) {
          try {
            selected = JSON.parse(raw);
          } catch {
            selected = [];
          }
        }
        const selectedSet = new Set(selected);
        for (const opt of options) {
          parts.push((selectedSet.has(opt) ? 1 : 0) * q.weight);
        }
        break;
      }

      case "text": {
        const text: string = raw !== undefined ? tryParseString(raw) : "";
        const words = text.trim().split(/\s+/).filter(Boolean);
        const wordCount = words.length;
        const avgWordLen =
          wordCount > 0
            ? words.reduce((sum, w) => sum + w.length, 0) / wordCount
            : 0;
        // Normalise to a rough [0, 1] range
        parts.push((wordCount / 100) * q.weight);
        parts.push((avgWordLen / 20) * q.weight);
        break;
      }
    }
  }

  return parts;
}

function tryParseString(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : String(parsed);
  } catch {
    return raw;
  }
}

// ─── Distance / similarity helpers ──────────────────────────────────────────

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export function euclideanDistance(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

// ─── 2-D projection (simplified force-directed / t-SNE-like) ────────────────

/**
 * Project high-dimensional vectors to 2-D positions using an iterative
 * force-directed layout inspired by t-SNE / UMAP.
 *
 * Algorithm:
 *  1. Initialise positions randomly.
 *  2. Compute pairwise Euclidean distances in high-dim space.
 *  3. For ~200 iterations, apply attractive forces between similar points
 *     and repulsive forces between dissimilar points.
 *  4. Normalise final positions to the [0, 1] range.
 */
export function projectToUMAP(vectors: ParticipantVector[]): ParticipantVector[] {
  const n = vectors.length;
  if (n === 0) return [];
  if (n === 1) {
    return [{ ...vectors[0], position: { x: 0.5, y: 0.5 } }];
  }

  // 1. Compute pairwise distances in high-dimensional space
  const highDist: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(0),
  );
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = euclideanDistance(vectors[i].vector, vectors[j].vector);
      highDist[i][j] = d;
      highDist[j][i] = d;
    }
  }

  // Compute pairwise affinities (Gaussian kernel)
  const sigma = medianOfArray(
    highDist.flatMap((row, i) => row.filter((_, j) => j !== i)),
  );
  const sigmaSquared = (sigma === 0 ? 1 : sigma) ** 2;

  const affinity: number[][] = Array.from({ length: n }, () =>
    new Array<number>(n).fill(0),
  );
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const p = Math.exp(-(highDist[i][j] ** 2) / (2 * sigmaSquared));
      affinity[i][j] = p;
      affinity[j][i] = p;
    }
  }

  // 2. Initialise 2-D positions randomly (seeded with index for determinism)
  const positions: Array<[number, number]> = vectors.map((_, i) => [
    pseudoRandom(i * 2) * 2 - 1,
    pseudoRandom(i * 2 + 1) * 2 - 1,
  ]);

  // 3. Iterative force-directed optimisation
  const ITERATIONS = 200;
  const LEARNING_RATE_INITIAL = 1.0;
  const REPULSION_STRENGTH = 0.01;

  for (let iter = 0; iter < ITERATIONS; iter++) {
    const lr = LEARNING_RATE_INITIAL * (1 - iter / ITERATIONS);

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;

        const dx = positions[j][0] - positions[i][0];
        const dy = positions[j][1] - positions[i][1];
        const lowDist = Math.sqrt(dx * dx + dy * dy) + 1e-8;

        // Attractive force proportional to high-dim affinity
        const attraction = affinity[i][j];
        fx += attraction * (dx / lowDist);
        fy += attraction * (dy / lowDist);

        // Repulsive force inversely proportional to low-dim distance
        const repulsion = REPULSION_STRENGTH / (lowDist * lowDist);
        fx -= repulsion * (dx / lowDist);
        fy -= repulsion * (dy / lowDist);
      }

      positions[i][0] += lr * fx;
      positions[i][1] += lr * fy;
    }
  }

  // 4. Normalise to [0, 1]
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of positions) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;

  return vectors.map((v, i) => ({
    ...v,
    position: {
      x: (positions[i][0] - minX) / rangeX,
      y: (positions[i][1] - minY) / rangeY,
    },
  }));
}

// ─── Internal helpers ────────────────────────────────────────────────────────

/** Simple deterministic pseudo-random based on index (not cryptographic). */
function pseudoRandom(seed: number): number {
  let x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
}

/** Median of a numeric array. */
function medianOfArray(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}
