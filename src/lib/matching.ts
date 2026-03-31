import { v4 as uuidv4 } from "uuid";
import { ParticipantVector, cosineSimilarity } from "./embedding";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MatchGroup {
  id: string;
  name: string;
  members: string[]; // participant IDs
  centroid?: number[];
}

export type MatchingStrategy = "complementary" | "similar" | "balanced";

// ─── Group name generator ────────────────────────────────────────────────────

const GROUP_NAMES = [
  "Alpha",
  "Beta",
  "Gamma",
  "Delta",
  "Epsilon",
  "Zeta",
  "Eta",
  "Theta",
  "Iota",
  "Kappa",
  "Lambda",
  "Mu",
  "Nu",
  "Xi",
  "Omicron",
  "Pi",
  "Rho",
  "Sigma",
  "Tau",
  "Upsilon",
  "Phi",
  "Chi",
  "Psi",
  "Omega",
];

function groupName(index: number): string {
  if (index < GROUP_NAMES.length) {
    return `Team ${GROUP_NAMES[index]}`;
  }
  return `Team ${index + 1}`;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Partition participants into groups of approximately `groupSize` members
 * using the requested strategy.
 */
export function matchParticipants(
  vectors: ParticipantVector[],
  groupSize: number,
  strategy: MatchingStrategy,
): MatchGroup[] {
  if (vectors.length === 0) return [];
  const effectiveGroupSize = Math.max(1, groupSize);
  const numGroups = Math.max(1, Math.round(vectors.length / effectiveGroupSize));

  switch (strategy) {
    case "complementary":
      return complementaryMatch(vectors, numGroups);
    case "similar":
      return similarMatch(vectors, numGroups);
    case "balanced":
      return balancedMatch(vectors, numGroups);
  }
}

// ─── Complementary: maximise diversity within each group ─────────────────────

function complementaryMatch(
  vectors: ParticipantVector[],
  numGroups: number,
): MatchGroup[] {
  const n = vectors.length;
  const assigned = new Set<number>();

  // Initialise groups with seeds spread across the dataset
  const groups: number[][] = Array.from({ length: numGroups }, () => []);
  const centroids: number[][] = [];

  // Pick seeds: first seed is index 0, subsequent seeds are the participant
  // most different from already-chosen seeds (k-means++ style).
  const seeds: number[] = [0];
  assigned.add(0);

  for (let g = 1; g < numGroups; g++) {
    let bestIdx = -1;
    let bestMinDist = -1;
    for (let i = 0; i < n; i++) {
      if (assigned.has(i)) continue;
      let minSim = Infinity;
      for (const s of seeds) {
        const sim = cosineSimilarity(vectors[i].vector, vectors[s].vector);
        if (sim < minSim) minSim = sim;
      }
      // We want the point LEAST similar to any seed
      if (bestIdx === -1 || minSim < bestMinDist) {
        bestMinDist = minSim;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    seeds.push(bestIdx);
    assigned.add(bestIdx);
  }

  // Assign seeds to their groups
  for (let g = 0; g < seeds.length; g++) {
    groups[g].push(seeds[g]);
    centroids.push([...vectors[seeds[g]].vector]);
  }

  // Greedy round-robin: for each unfilled slot, pick participant most
  // *different* from the current group centroid.
  const remaining = Array.from({ length: n }, (_, i) => i).filter(
    (i) => !assigned.has(i),
  );

  // Sort groups by size so we fill the smallest group first each round.
  while (remaining.length > 0) {
    // Pick the group with the fewest members
    let minGroupIdx = 0;
    for (let g = 1; g < numGroups; g++) {
      if (groups[g].length < groups[minGroupIdx].length) minGroupIdx = g;
    }

    // Find participant most different from this group's centroid
    let bestRemainingIdx = -1;
    let bestSim = Infinity;
    for (let r = 0; r < remaining.length; r++) {
      const sim = cosineSimilarity(
        vectors[remaining[r]].vector,
        centroids[minGroupIdx],
      );
      if (sim < bestSim) {
        bestSim = sim;
        bestRemainingIdx = r;
      }
    }

    const chosenIdx = remaining.splice(bestRemainingIdx, 1)[0];
    groups[minGroupIdx].push(chosenIdx);
    centroids[minGroupIdx] = computeCentroid(
      groups[minGroupIdx].map((i) => vectors[i].vector),
    );
  }

  return groups.map((memberIndices, g) => ({
    id: uuidv4(),
    name: groupName(g),
    members: memberIndices.map((i) => vectors[i].participantId),
    centroid: centroids[g],
  }));
}

// ─── Similar: minimise diversity (k-means clustering) ────────────────────────

function similarMatch(
  vectors: ParticipantVector[],
  numGroups: number,
): MatchGroup[] {
  const n = vectors.length;
  const k = Math.min(numGroups, n);
  const dim = vectors[0].vector.length;

  // K-means++ initialisation
  const centroids: number[][] = [];
  centroids.push([...vectors[0].vector]);

  for (let c = 1; c < k; c++) {
    // Compute distance of each point to nearest existing centroid
    const dists: number[] = [];
    let totalDist = 0;
    for (let i = 0; i < n; i++) {
      let minDist = Infinity;
      for (const cent of centroids) {
        const d = euclideanDistanceSquared(vectors[i].vector, cent);
        if (d < minDist) minDist = d;
      }
      dists.push(minDist);
      totalDist += minDist;
    }
    // Weighted random selection (deterministic: pick proportional max)
    let target = pseudoRandom(c) * totalDist;
    let chosen = 0;
    for (let i = 0; i < n; i++) {
      target -= dists[i];
      if (target <= 0) {
        chosen = i;
        break;
      }
    }
    centroids.push([...vectors[chosen].vector]);
  }

  // K-means iterations
  let assignments = new Array<number>(n).fill(0);
  const MAX_ITERS = 50;

  for (let iter = 0; iter < MAX_ITERS; iter++) {
    // Assign each point to nearest centroid
    const newAssignments = new Array<number>(n).fill(0);
    for (let i = 0; i < n; i++) {
      let bestCluster = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const d = euclideanDistanceSquared(vectors[i].vector, centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestCluster = c;
        }
      }
      newAssignments[i] = bestCluster;
    }

    // Check convergence
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (newAssignments[i] !== assignments[i]) {
        changed = true;
        break;
      }
    }
    assignments = newAssignments;
    if (!changed) break;

    // Recompute centroids
    for (let c = 0; c < k; c++) {
      const clusterVectors: number[][] = [];
      for (let i = 0; i < n; i++) {
        if (assignments[i] === c) clusterVectors.push(vectors[i].vector);
      }
      if (clusterVectors.length > 0) {
        centroids[c] = computeCentroid(clusterVectors);
      }
    }
  }

  // Build groups from assignments
  const groupMembers: number[][] = Array.from({ length: k }, () => []);
  for (let i = 0; i < n; i++) {
    groupMembers[assignments[i]].push(i);
  }

  // Remove empty groups
  const nonEmpty = groupMembers.filter((g) => g.length > 0);

  return nonEmpty.map((memberIndices, g) => ({
    id: uuidv4(),
    name: groupName(g),
    members: memberIndices.map((i) => vectors[i].participantId),
    centroid: computeCentroid(memberIndices.map((i) => vectors[i].vector)),
  }));
}

// ─── Balanced: round-robin across sorted dimensions ──────────────────────────

function balancedMatch(
  vectors: ParticipantVector[],
  numGroups: number,
): MatchGroup[] {
  const n = vectors.length;
  if (n === 0) return [];

  const dim = vectors[0].vector.length;

  // Compute a composite sorting score: weighted sum across dimensions.
  // Weight each dimension by its variance so high-variance dims dominate.
  const means = new Array<number>(dim).fill(0);
  for (const v of vectors) {
    for (let d = 0; d < dim; d++) means[d] += v.vector[d];
  }
  for (let d = 0; d < dim; d++) means[d] /= n;

  const variances = new Array<number>(dim).fill(0);
  for (const v of vectors) {
    for (let d = 0; d < dim; d++) {
      const diff = v.vector[d] - means[d];
      variances[d] += diff * diff;
    }
  }
  for (let d = 0; d < dim; d++) variances[d] /= n;

  const totalVariance = variances.reduce((s, v) => s + v, 0) || 1;

  // For each participant compute a single sort key
  const indexed = vectors.map((v, i) => {
    let score = 0;
    for (let d = 0; d < dim; d++) {
      score += (variances[d] / totalVariance) * v.vector[d];
    }
    return { idx: i, score };
  });

  // Sort by composite score
  indexed.sort((a, b) => a.score - b.score);

  // Round-robin (snake draft) distribution into groups
  const groups: number[][] = Array.from({ length: numGroups }, () => []);
  let forward = true;
  let groupIdx = 0;

  for (const item of indexed) {
    groups[groupIdx].push(item.idx);

    if (forward) {
      groupIdx++;
      if (groupIdx >= numGroups) {
        groupIdx = numGroups - 1;
        forward = false;
      }
    } else {
      groupIdx--;
      if (groupIdx < 0) {
        groupIdx = 0;
        forward = true;
      }
    }
  }

  return groups
    .filter((g) => g.length > 0)
    .map((memberIndices, g) => ({
      id: uuidv4(),
      name: groupName(g),
      members: memberIndices.map((i) => vectors[i].participantId),
      centroid: computeCentroid(memberIndices.map((i) => vectors[i].vector)),
    }));
}

// ─── Internal helpers ────────────────────────────────────────────────────────

function computeCentroid(vecs: number[][]): number[] {
  if (vecs.length === 0) return [];
  const dim = vecs[0].length;
  const centroid = new Array<number>(dim).fill(0);
  for (const v of vecs) {
    for (let d = 0; d < dim; d++) centroid[d] += v[d];
  }
  for (let d = 0; d < dim; d++) centroid[d] /= vecs.length;
  return centroid;
}

function euclideanDistanceSquared(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return sum;
}

/** Simple deterministic pseudo-random for seed selection. */
function pseudoRandom(seed: number): number {
  let x = Math.sin(seed + 1) * 10000;
  return x - Math.floor(x);
}
