"use client";

import React, { useRef, useEffect, useCallback, useState } from "react";

// --- Types ---

interface Participant {
  participantId: string;
  name: string;
  avatarUrl?: string;
  position: { x: number; y: number };
}

interface Group {
  id: string;
  name: string;
  members: string[];
}

interface VisualizationProps {
  participants: Array<Participant>;
  groups?: Array<Group>;
  drawMode?: boolean;
  onLassoComplete?: (memberIds: string[]) => void;
  onParticipantClick?: (participantId: string) => void;
  onGroupClick?: (groupId: string) => void;
}

// --- Constants ---

const NODE_RADIUS = 16;
const LABEL_FONT_SIZE = 10;
const LABEL_GAP = 6;
const GRID_DOT_SPACING = 32;
const GRID_DOT_RADIUS = 1;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 50;
const ZOOM_SENSITIVITY = 0.0015;
const ANIMATION_FRAMES = 60;
const PADDING = 60;

const GROUP_COLORS = [
  "#8B5CF6",
  "#06B6D4",
  "#F59E0B",
  "#EF4444",
  "#22C55E",
  "#EC4899",
  "#3B82F6",
  "#F97316",
];

const COLORS = {
  bg: "#FAFBFC",
  gridDot: "#E5E7EB",
  nodeBorder: "#D1D5DB",
  text: "#6B7280",
  tooltipBg: "#FFFFFF",
  tooltipBorder: "#E8EAED",
  tooltipText: "#111111",
};

// --- Helpers ---

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Deterministic color from a string */
function stringToColor(s: string): string {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = s.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = ((hash % 360) + 360) % 360;
  return `hsl(${hue}, 55%, 45%)`;
}

/** Graham scan convex hull. Returns points in CCW order. */
function convexHull(points: { x: number; y: number }[]): { x: number; y: number }[] {
  if (points.length <= 1) return [...points];
  if (points.length === 2) return [...points];

  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);

  function cross(o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  const lower: { x: number; y: number }[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: { x: number; y: number }[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Draw a smooth closed shape through hull points with padding */
function drawSmoothHull(
  ctx: CanvasRenderingContext2D,
  hull: { x: number; y: number }[],
  padding: number
) {
  if (hull.length === 0) return;

  if (hull.length === 1) {
    ctx.beginPath();
    ctx.arc(hull[0].x, hull[0].y, padding, 0, Math.PI * 2);
    return;
  }

  if (hull.length === 2) {
    const dx = hull[1].x - hull[0].x;
    const dy = hull[1].y - hull[0].y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx = (-dy / len) * padding;
    const ny = (dx / len) * padding;

    ctx.beginPath();
    ctx.arc(hull[0].x, hull[0].y, padding, Math.atan2(-nx, ny) + Math.PI, Math.atan2(-nx, ny), false);
    ctx.arc(hull[1].x, hull[1].y, padding, Math.atan2(-nx, ny), Math.atan2(-nx, ny) + Math.PI, false);
    ctx.closePath();
    return;
  }

  // Expand hull outward by padding
  const expanded: { x: number; y: number }[] = [];
  for (let i = 0; i < hull.length; i++) {
    const prev = hull[(i - 1 + hull.length) % hull.length];
    const curr = hull[i];
    const next = hull[(i + 1) % hull.length];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    const nx = -(dy1 + dy2);
    const ny = dx1 + dx2;
    const len = Math.sqrt(nx * nx + ny * ny) || 1;

    expanded.push({
      x: curr.x + (nx / len) * padding,
      y: curr.y + (ny / len) * padding,
    });
  }

  // Draw with rounded corners using quadratic curves
  ctx.beginPath();
  const last = expanded[expanded.length - 1];
  const first = expanded[0];
  ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);

  for (let i = 0; i < expanded.length; i++) {
    const curr = expanded[i];
    const next = expanded[(i + 1) % expanded.length];
    ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
  }
  ctx.closePath();
}

// --- Component ---

export default function Visualization({ participants, groups, drawMode, onLassoComplete, onParticipantClick, onGroupClick }: VisualizationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);

  // Interaction state in refs to avoid re-renders
  const panRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number; startX: number; startY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
    startX: 0,
    startY: 0,
  });
  const hoverIdRef = useRef<string | null>(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef({ width: 0, height: 0 });
  const dprRef = useRef(1);

  // Popup state for clicked participant
  const [popup, setPopup] = useState<{
    participantId: string;
    name: string;
    groupName: string | null;
    screenX: number;
    screenY: number;
    loading: boolean;
    explanation: string | null;
    groupId: string | null;
  } | null>(null);

  // Lasso drawing state
  const lassoRef = useRef<{ active: boolean; points: Array<{ x: number; y: number }>; color: string }>({
    active: false,
    points: [],
    color: GROUP_COLORS[0],
  });
  const drawModeRef = useRef(drawMode);
  drawModeRef.current = drawMode;

  // Animation state
  const animFrameRef = useRef(0);
  const currentPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const startPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const targetPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const prevGroupsRef = useRef<string>("");

  // Loaded avatar images
  const avatarImages = useRef<Map<string, HTMLImageElement>>(new Map());
  const [, forceUpdate] = useState(0);

  // Load avatar images
  useEffect(() => {
    for (const p of participants) {
      if (p.avatarUrl && !avatarImages.current.has(p.participantId)) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = p.avatarUrl;
        img.onload = () => {
          avatarImages.current.set(p.participantId, img);
          forceUpdate((n) => n + 1);
        };
        img.onerror = () => {
          // Silently fail; fallback to initial letter
        };
      }
    }
  }, [participants]);

  // Detect group changes and reset animation
  useEffect(() => {
    const groupSig = JSON.stringify(groups?.map((g) => g.id + g.members.join(",")).sort());
    const changed = groupSig !== prevGroupsRef.current;
    prevGroupsRef.current = groupSig;

    const { width, height } = sizeRef.current;
    const w = width || 800;
    const h = height || 600;

    for (const p of participants) {
      const tx = PADDING + p.position.x * (w - PADDING * 2);
      const ty = PADDING + p.position.y * (h - PADDING * 2);
      targetPositions.current.set(p.participantId, { x: tx, y: ty });

      if (changed || !currentPositions.current.has(p.participantId)) {
        // Start from random position for animation
        const sx = Math.random() * w;
        const sy = Math.random() * h;
        startPositions.current.set(p.participantId, { x: sx, y: sy });
        currentPositions.current.set(p.participantId, { x: sx, y: sy });
      } else {
        // Animate from current position to new target
        const cur = currentPositions.current.get(p.participantId)!;
        startPositions.current.set(p.participantId, { x: cur.x, y: cur.y });
      }
    }

    animFrameRef.current = 0;
  }, [participants, groups]);

  // Convert screen coords to world coords
  const screenToWorld = useCallback((sx: number, sy: number) => {
    const { width, height } = sizeRef.current;
    const zoom = zoomRef.current;
    const pan = panRef.current;
    const cx = width / 2;
    const cy = height / 2;
    return {
      x: (sx - cx - pan.x) / zoom + cx,
      y: (sy - cy - pan.y) / zoom + cy,
    };
  }, []);

  // Convert world coords to screen coords
  const worldToScreen = useCallback((wx: number, wy: number) => {
    const { width, height } = sizeRef.current;
    const zoom = zoomRef.current;
    const pan = panRef.current;
    const cx = width / 2;
    const cy = height / 2;
    return {
      x: (wx - cx) * zoom + cx + pan.x,
      y: (wy - cy) * zoom + cy + pan.y,
    };
  }, []);

  // Hit test for participant nodes
  const hitTest = useCallback(
    (mx: number, my: number): string | null => {
      const world = screenToWorld(mx, my);
      const zoom = zoomRef.current;
      // Use a generous hit area (1.5x visual radius) to make clicking easier
      const radius = (NODE_RADIUS * 1.5) / zoom;

      for (let i = participants.length - 1; i >= 0; i--) {
        const p = participants[i];
        const pos = currentPositions.current.get(p.participantId);
        if (!pos) continue;
        const dx = world.x - pos.x;
        const dy = world.y - pos.y;
        if (dx * dx + dy * dy <= radius * radius) {
          return p.participantId;
        }
      }
      return null;
    },
    [participants, screenToWorld]
  );

  // Draw everything
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    const dpr = dprRef.current;
    const zoom = zoomRef.current;
    const pan = panRef.current;

    // Update animation
    if (animFrameRef.current < ANIMATION_FRAMES) {
      animFrameRef.current++;
      const t = easeOutCubic(animFrameRef.current / ANIMATION_FRAMES);

      for (const p of participants) {
        const start = startPositions.current.get(p.participantId);
        const target = targetPositions.current.get(p.participantId);
        if (start && target) {
          currentPositions.current.set(p.participantId, {
            x: lerp(start.x, target.x, t),
            y: lerp(start.y, target.y, t),
          });
        }
      }
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Clear
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);

    // Apply camera transform
    const cx = width / 2;
    const cy = height / 2;
    ctx.translate(cx + pan.x, cy + pan.y);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);

    // --- Grid dots ---
    const invZoom = 1 / zoom;
    const topLeft = screenToWorld(0, 0);
    const bottomRight = screenToWorld(width, height);

    const startX = Math.floor(topLeft.x / GRID_DOT_SPACING) * GRID_DOT_SPACING;
    const startY = Math.floor(topLeft.y / GRID_DOT_SPACING) * GRID_DOT_SPACING;

    ctx.fillStyle = COLORS.gridDot;
    for (let gx = startX; gx <= bottomRight.x; gx += GRID_DOT_SPACING) {
      for (let gy = startY; gy <= bottomRight.y; gy += GRID_DOT_SPACING) {
        ctx.beginPath();
        ctx.arc(gx, gy, GRID_DOT_RADIUS * invZoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Build participant lookup
    const participantMap = new Map<string, Participant>();
    for (const p of participants) {
      participantMap.set(p.participantId, p);
    }

    // Build group membership lookup
    const memberGroup = new Map<string, { group: Group; colorIndex: number }>();
    if (groups) {
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        for (const mid of g.members) {
          memberGroup.set(mid, { group: g, colorIndex: gi });
        }
      }
    }

    // --- Draw group hulls and connections ---
    if (groups) {
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        const color = GROUP_COLORS[gi % GROUP_COLORS.length];
        const memberPositions: { x: number; y: number }[] = [];

        for (const mid of g.members) {
          const pos = currentPositions.current.get(mid);
          if (pos) memberPositions.push(pos);
        }

        if (memberPositions.length === 0) continue;

        // Centroid
        const centroid = {
          x: memberPositions.reduce((s, p) => s + p.x, 0) / memberPositions.length,
          y: memberPositions.reduce((s, p) => s + p.y, 0) / memberPositions.length,
        };

        // Convex hull
        if (memberPositions.length >= 2) {
          const hull = convexHull(memberPositions);
          drawSmoothHull(ctx, hull, NODE_RADIUS + 16);

          ctx.fillStyle = hexToRgba(color, 0.08);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, 0.4);
          ctx.lineWidth = 1.5 * invZoom;
          ctx.stroke();
        } else {
          // Single member - draw circle
          ctx.beginPath();
          ctx.arc(memberPositions[0].x, memberPositions[0].y, NODE_RADIUS + 16, 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(color, 0.08);
          ctx.fill();
          ctx.strokeStyle = hexToRgba(color, 0.4);
          ctx.lineWidth = 1.5 * invZoom;
          ctx.stroke();
        }

        // Connection lines to centroid
        ctx.strokeStyle = hexToRgba(color, 0.15);
        ctx.lineWidth = 1 * invZoom;
        for (const pos of memberPositions) {
          ctx.beginPath();
          ctx.moveTo(pos.x, pos.y);
          ctx.lineTo(centroid.x, centroid.y);
          ctx.stroke();
        }

        // Group label at centroid — only show on hover
        const isCentroidHovered = (() => {
          const hovId = hoverIdRef.current;
          if (!hovId) return false;
          return g.members.includes(hovId);
        })();
        if (isCentroidHovered) {
          const labelSize = 12 * invZoom;
          ctx.font = `600 ${labelSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.fillStyle = hexToRgba(color, 0.7);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(g.name, centroid.x, centroid.y);
        }
      }
    }

    // --- Draw participant nodes ---
    const hoveredId = hoverIdRef.current;

    for (const p of participants) {
      const pos = currentPositions.current.get(p.participantId);
      if (!pos) continue;

      const r = NODE_RADIUS * invZoom;
      const isHovered = p.participantId === hoveredId;
      const groupInfo = memberGroup.get(p.participantId);

      // Glow for hovered node
      if (isHovered) {
        ctx.save();
        ctx.shadowColor = groupInfo
          ? GROUP_COLORS[groupInfo.colorIndex % GROUP_COLORS.length]
          : "#A1A1AA";
        ctx.shadowBlur = 16 * invZoom;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.fillStyle = "transparent";
        ctx.fill();
        ctx.restore();
      }

      // Group ring
      if (groupInfo) {
        const ringColor = GROUP_COLORS[groupInfo.colorIndex % GROUP_COLORS.length];
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r + 3 * invZoom, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(ringColor, 0.8);
        ctx.fill();
      }

      // Main circle
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);

      const avatar = avatarImages.current.get(p.participantId);
      if (avatar) {
        ctx.save();
        ctx.clip();
        ctx.drawImage(avatar, pos.x - r, pos.y - r, r * 2, r * 2);
        ctx.restore();

        // Border
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = isHovered ? "#52525B" : COLORS.nodeBorder;
        ctx.lineWidth = 1.5 * invZoom;
        ctx.stroke();
      } else {
        // Colored circle with initial
        ctx.fillStyle = stringToColor(p.name);
        ctx.fill();
        ctx.strokeStyle = isHovered ? "#52525B" : COLORS.nodeBorder;
        ctx.lineWidth = 1.5 * invZoom;
        ctx.stroke();

        // Initial letter
        const fontSize = 14 * invZoom;
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.name.charAt(0).toUpperCase(), pos.x, pos.y);
      }

      // Name label below
      const labelFontSize = LABEL_FONT_SIZE * invZoom;
      ctx.font = `400 ${labelFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(p.name, pos.x, pos.y + r + LABEL_GAP * invZoom);
    }

    // --- Tooltip ---
    if (hoveredId) {
      const hoveredP = participantMap.get(hoveredId);
      const hoveredPos = currentPositions.current.get(hoveredId);
      if (hoveredP && hoveredPos) {
        // Reset transform to draw in screen space
        ctx.restore();
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const screen = worldToScreen(hoveredPos.x, hoveredPos.y);
        const tooltipText = hoveredP.name;
        const groupInfo = memberGroup.get(hoveredId);
        const groupLabel = groupInfo ? ` - ${groupInfo.group.name}` : "";
        const fullText = tooltipText + groupLabel;

        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const metrics = ctx.measureText(fullText);
        const tw = metrics.width + 20;
        const th = 30;
        let tx = screen.x - tw / 2;
        let ty = screen.y - NODE_RADIUS * zoom - 14 - th;

        // Clamp to viewport
        tx = Math.max(4, Math.min(width - tw - 4, tx));
        ty = Math.max(4, ty);

        // Background
        ctx.beginPath();
        const br = 6;
        ctx.moveTo(tx + br, ty);
        ctx.lineTo(tx + tw - br, ty);
        ctx.quadraticCurveTo(tx + tw, ty, tx + tw, ty + br);
        ctx.lineTo(tx + tw, ty + th - br);
        ctx.quadraticCurveTo(tx + tw, ty + th, tx + tw - br, ty + th);
        ctx.lineTo(tx + br, ty + th);
        ctx.quadraticCurveTo(tx, ty + th, tx, ty + th - br);
        ctx.lineTo(tx, ty + br);
        ctx.quadraticCurveTo(tx, ty, tx + br, ty);
        ctx.closePath();

        ctx.fillStyle = COLORS.tooltipBg;
        ctx.fill();
        ctx.strokeStyle = COLORS.tooltipBorder;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Text
        ctx.fillStyle = COLORS.tooltipText;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(fullText, tx + tw / 2, ty + th / 2);

        ctx.restore();
        return; // skip the normal restore below
      }
    }

    ctx.restore();

    // --- Draw lasso path (in screen space) ---
    if (lassoRef.current.points.length > 1) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pts = lassoRef.current.points;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      if (!lassoRef.current.active) {
        ctx.closePath();
      }
      const lassoColor = lassoRef.current.color;
      ctx.strokeStyle = lassoColor;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hexToRgba(lassoColor, 0.08);
      ctx.fill();
      ctx.restore();
    }

    // Draw mode indicator
    if (drawModeRef.current) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#6C47FF";
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.globalAlpha = 0.7;
      ctx.fillText("✏ Draw a shape around participants to group them", 16, 16);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }, [participants, groups, screenToWorld, worldToScreen]);

  // Animation loop
  useEffect(() => {
    let running = true;

    const loop = () => {
      if (!running) return;
      draw();
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      running = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [draw]);

  // Resize observer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const canvas = canvasRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      dprRef.current = dpr;

      const oldWidth = sizeRef.current.width;
      const oldHeight = sizeRef.current.height;
      sizeRef.current = { width: rect.width, height: rect.height };

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      // Update target positions on resize
      if (rect.width > 0 && rect.height > 0) {
        for (const p of participants) {
          const tx = PADDING + p.position.x * (rect.width - PADDING * 2);
          const ty = PADDING + p.position.y * (rect.height - PADDING * 2);
          targetPositions.current.set(p.participantId, { x: tx, y: ty });

          // If first render, also randomize start
          if (!currentPositions.current.has(p.participantId)) {
            const sx = Math.random() * rect.width;
            const sy = Math.random() * rect.height;
            startPositions.current.set(p.participantId, { x: sx, y: sy });
            currentPositions.current.set(p.participantId, { x: sx, y: sy });
          } else if (oldWidth > 0 && oldHeight > 0) {
            // Scale current positions proportionally
            const cur = currentPositions.current.get(p.participantId)!;
            currentPositions.current.set(p.participantId, {
              x: (cur.x / oldWidth) * rect.width,
              y: (cur.y / oldHeight) * rect.height,
            });
            startPositions.current.set(p.participantId, {
              ...currentPositions.current.get(p.participantId)!,
            });
          }
        }
        animFrameRef.current = 0;
      }
    };

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    updateSize();

    return () => observer.disconnect();
  }, [participants]);

  // World-to-screen helper for lasso hit testing
  const worldToScreenFn = useCallback((wx: number, wy: number) => {
    const { width, height } = sizeRef.current;
    const zoom = zoomRef.current;
    const pan = panRef.current;
    const cx = width / 2;
    const cy = height / 2;
    return {
      x: (wx - cx) * zoom + cx + pan.x,
      y: (wy - cy) * zoom + cy + pan.y,
    };
  }, []);

  // Point-in-polygon test for lasso
  const pointInPolygon = useCallback((px: number, py: number, polygon: Array<{ x: number; y: number }>): boolean => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x, yi = polygon[i].y;
      const xj = polygon[j].x, yj = polygon[j].y;
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }, []);

  // Mouse / pointer event handlers
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (drawModeRef.current) {
      // Start lasso — pick next color based on existing group count
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const nextColorIdx = (groups?.length ?? 0) % GROUP_COLORS.length;
      lassoRef.current = { active: true, points: [{ x, y }], color: GROUP_COLORS[nextColorIdx] };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } else {
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY, startX: e.clientX, startY: e.clientY };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    }
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };

      if (drawModeRef.current && lassoRef.current.active) {
        // Add point to lasso (throttle by distance)
        const pts = lassoRef.current.points;
        const last = pts[pts.length - 1];
        const dx = mouseRef.current.x - last.x;
        const dy = mouseRef.current.y - last.y;
        if (dx * dx + dy * dy > 16) {
          pts.push({ x: mouseRef.current.x, y: mouseRef.current.y });
        }
      } else if (dragRef.current.active) {
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        panRef.current.x += dx;
        panRef.current.y += dy;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        hoverIdRef.current = null;
      } else {
        hoverIdRef.current = hitTest(mouseRef.current.x, mouseRef.current.y);
      }
    },
    [hitTest]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (drawModeRef.current && lassoRef.current.active && lassoRef.current.points.length > 4) {
      const polygon = lassoRef.current.points;
      const insideIds: string[] = [];

      for (const p of participants) {
        const pos = currentPositions.current.get(p.participantId);
        if (!pos) continue;
        const screen = worldToScreenFn(pos.x, pos.y);
        if (pointInPolygon(screen.x, screen.y, polygon)) {
          insideIds.push(p.participantId);
        }
      }

      if (insideIds.length > 0 && onLassoComplete) {
        onLassoComplete(insideIds);
      }
    } else if (!drawModeRef.current) {
      // Detect click (no significant drag movement)
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      const isClick = dx * dx + dy * dy < 25; // less than 5px movement

      if (isClick) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          const clickedId = hitTest(mx, my);

          if (clickedId) {
            // Find participant info
            const clickedP = participants.find((p) => p.participantId === clickedId);
            const clickedGroup = groups?.find((g) => g.members.includes(clickedId));

            // Show popup on map
            setPopup({
              participantId: clickedId,
              name: clickedP?.name || "",
              groupName: clickedGroup?.name || null,
              groupId: clickedGroup?.id || null,
              screenX: mx,
              screenY: my,
              loading: true,
              explanation: null,
            });

            // Fetch AI explanation
            if (clickedGroup) {
              fetch("/api/explain", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ participantId: clickedId, groupId: clickedGroup.id }),
              })
                .then((r) => r.ok ? r.json() : Promise.reject())
                .then((data) => {
                  setPopup((prev) => prev && prev.participantId === clickedId
                    ? { ...prev, loading: false, explanation: data.explanation }
                    : prev
                  );
                })
                .catch(() => {
                  setPopup((prev) => prev && prev.participantId === clickedId
                    ? { ...prev, loading: false, explanation: "Could not load analysis." }
                    : prev
                  );
                });
            } else {
              setPopup((prev) => prev ? { ...prev, loading: false, explanation: "This participant is not in a group yet." } : prev);
            }

            // Also fire external callbacks
            if (onParticipantClick) onParticipantClick(clickedId);
            if (onGroupClick && clickedGroup) onGroupClick(clickedGroup.id);
          } else {
            // Clicked empty space — close popup
            setPopup(null);
          }
        }
      }
    }

    lassoRef.current = { active: false, points: [], color: GROUP_COLORS[0] };
    dragRef.current.active = false;
  }, [participants, groups, pointInPolygon, onLassoComplete, worldToScreenFn, hitTest, onParticipantClick, onGroupClick]);

  // Zoom toward center by a given factor
  const zoomBy = useCallback((factor: number) => {
    const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * factor));
    const { width, height } = sizeRef.current;
    const cx = width / 2;
    const cy = height / 2;
    const f = newZoom / zoomRef.current;
    panRef.current.x = cx - f * (cx - panRef.current.x - cx) - cx;
    panRef.current.y = cy - f * (cy - panRef.current.y - cy) - cy;
    zoomRef.current = newZoom;
  }, []);

  const resetView = useCallback(() => {
    zoomRef.current = 1;
    panRef.current = { x: 0, y: 0 };
  }, []);

  // Native wheel listener with passive:false to prevent page scroll
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = -e.deltaY * ZOOM_SENSITIVITY;
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomRef.current * (1 + delta)));
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { width, height } = sizeRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const factor = newZoom / zoomRef.current;
      panRef.current.x = mx - factor * (mx - panRef.current.x - cx) - cx;
      panRef.current.y = my - factor * (my - panRef.current.y - cy) - cy;
      zoomRef.current = newZoom;
    };

    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const handlePointerLeave = useCallback(() => {
    hoverIdRef.current = null;
    dragRef.current.active = false;
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        aspectRatio: "1 / 1",
        position: "relative",
        overflow: "hidden",
        background: COLORS.bg,
        borderRadius: 8,
      }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        style={{
          display: "block",
          cursor: drawMode ? "crosshair" : dragRef.current?.active ? "grabbing" : hoverIdRef.current ? "pointer" : "grab",
          touchAction: "none",
        }}
      />

      {/* Zoom controls */}
      <div
        style={{
          position: "absolute",
          bottom: 16,
          right: 16,
          display: "flex",
          flexDirection: "column",
          gap: 4,
          zIndex: 10,
        }}
      >
        <button
          onClick={() => zoomBy(1.5)}
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "white",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            fontWeight: 600,
            color: "#6B7280",
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#F3F4F6"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "white"; }}
          title="Zoom in"
        >
          +
        </button>
        <button
          onClick={() => zoomBy(0.67)}
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "white",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            fontWeight: 600,
            color: "#6B7280",
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#F3F4F6"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "white"; }}
          title="Zoom out"
        >
          −
        </button>
        <button
          onClick={resetView}
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "white",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#6B7280",
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#F3F4F6"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "white"; }}
          title="Reset view"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>
      </div>

      {/* Click popup */}
      {popup && (
        <div
          style={{
            position: "absolute",
            left: Math.min(popup.screenX, (sizeRef.current.width || 400) - 280),
            top: Math.max(8, popup.screenY - 160),
            width: 260,
            background: "white",
            border: "1px solid var(--border)",
            borderRadius: 14,
            boxShadow: "0 8px 32px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.06)",
            zIndex: 20,
            overflow: "hidden",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div style={{
            padding: "12px 14px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>{popup.name}</div>
              {popup.groupName && (
                <div style={{ fontSize: 11, color: "#6C47FF", fontWeight: 600, marginTop: 2 }}>
                  {popup.groupName}
                </div>
              )}
            </div>
            <button
              onClick={() => setPopup(null)}
              style={{
                background: "none", border: "none", cursor: "pointer",
                color: "#9CA3AF", fontSize: 18, padding: "0 4px", lineHeight: 1,
              }}
            >
              &times;
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: "12px 14px" }}>
            <div style={{
              fontSize: 10, fontWeight: 700, color: "#6C47FF",
              textTransform: "uppercase" as const, letterSpacing: "0.08em", marginBottom: 6,
            }}>
              AI Analysis
            </div>
            {popup.loading ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#9CA3AF", fontSize: 12, padding: "8px 0" }}>
                <div style={{
                  width: 14, height: 14,
                  border: "2px solid #E5E7EB", borderTopColor: "#6C47FF",
                  borderRadius: "50%", animation: "spin 0.8s linear infinite",
                }} />
                Analyzing...
              </div>
            ) : (
              <div style={{ fontSize: 12, lineHeight: 1.7, color: "#3D3D4E" }}>
                {popup.explanation}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
