"use client";

import { use, useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Visualization from "@/components/Visualization";

/* ── Types ── */

interface Question {
  id: string;
  label: string;
  type: string;
  options: string;
  weight: number;
  order: number;
}

interface Participant {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  answers: { questionId: string; value: string }[];
}

interface GroupMember {
  participantId: string;
  participant: Participant;
}

interface Group {
  id: string;
  name: string;
  members: GroupMember[];
}

interface EventData {
  id: string;
  name: string;
  description: string;
  slug: string;
  status: string;
  groupSize: number;
  matchingStrategy: string;
  questions: Question[];
  participants: Participant[];
  groups: Group[];
}

interface VizParticipant {
  participantId: string;
  name: string;
  avatarUrl?: string;
  position: { x: number; y: number };
}

interface VizData {
  participants: VizParticipant[];
  groups: {
    id: string;
    name: string;
    members: GroupMember[];
  }[];
}

/* ── Helpers ── */

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "badge" },
  active: { label: "Active", className: "badge badge-primary" },
  matching: { label: "Matching", className: "badge badge-primary" },
  completed: { label: "Completed", className: "badge badge-success" },
};

function Spinner({ size = 40 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        border: "3px solid var(--border)",
        borderTopColor: "var(--primary)",
        borderRadius: "50%",
        animation: "spin 0.8s linear infinite",
      }}
    />
  );
}

/* ── Component ── */

export default function EventDashboard({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vizData, setVizData] = useState<VizData | null>(null);

  const [matching, setMatching] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editStrategy, setEditStrategy] = useState<string | null>(null);
  const [editGroupSize, setEditGroupSize] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [manualGroups, setManualGroups] = useState<Array<{ id: string; name: string; members: string[] }>>([]);
  const [seeding, setSeeding] = useState(false);
  const [viewMode, setViewMode] = useState<"grouped" | "umap">("grouped");

  // Group detail panel
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupDetail, setGroupDetail] = useState<{
    name: string;
    members: Array<{ id: string; name: string; avatarUrl?: string }>;
    breakdown: Array<{
      label: string;
      type: string;
      diversity: number;
      answers: Array<{ participantId: string; name: string; value: string }>;
    }>;
  } | null>(null);
  const [loadingGroupDetail, setLoadingGroupDetail] = useState(false);

  // AI explanation
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loadingExplanation, setLoadingExplanation] = useState(false);

  /* ── Fetch event ── */
  const fetchEvent = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${id}`);
      if (!res.ok) throw new Error("Event not found");
      const data: EventData = await res.json();
      setEvent(data);
      setError(null);
    } catch {
      setError("Failed to load event");
    } finally {
      setLoading(false);
    }
  }, [id]);

  /* ── Fetch visualization ── */
  const fetchViz = useCallback(async () => {
    try {
      const res = await fetch(`/api/events/${id}/visualize?layout=${viewMode}`);
      if (!res.ok) return;
      const data: VizData = await res.json();
      setVizData(data);
    } catch {
      // visualization is non-critical
    }
  }, [id, viewMode]);

  /* ── Initial load ── */
  useEffect(() => {
    fetchEvent();
    fetchViz();
  }, [fetchEvent, fetchViz]);

  /* ── Periodic refresh (30s) ── */
  useEffect(() => {
    const interval = setInterval(() => {
      fetchEvent();
      fetchViz();
    }, 30000);
    return () => clearInterval(interval);
  }, [fetchEvent, fetchViz]);

  /* ── Run matching ── */
  const runMatching = async () => {
    if (!event) return;
    setMatching(true);
    setMatchError(null);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Matching failed");
      }
      await fetchEvent();
      await fetchViz();
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : "Matching failed");
    } finally {
      setMatching(false);
    }
  };

  /* ── Handle group click ── */
  const handleGroupClick = async (groupId: string) => {
    setSelectedGroupId(groupId);
    setGroupDetail(null);
    setExplanation(null);
    setSelectedParticipantId(null);
    setLoadingGroupDetail(true);
    try {
      const res = await fetch(`/api/groups/${groupId}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setGroupDetail(data);
    } catch { /* ignore */ } finally {
      setLoadingGroupDetail(false);
    }
  };

  /* ── Handle participant click ── */
  const handleParticipantClick = async (participantId: string) => {
    if (!selectedGroupId) {
      // Find which group this participant belongs to
      const group = event?.groups.find((g) =>
        g.members.some((m) => m.participantId === participantId)
      );
      if (group) {
        await handleGroupClick(group.id);
      }
    }
    setSelectedParticipantId(participantId);
    setExplanation(null);
    setLoadingExplanation(true);
    try {
      const groupId = selectedGroupId || event?.groups.find((g) =>
        g.members.some((m) => m.participantId === participantId)
      )?.id;
      if (!groupId) { setLoadingExplanation(false); return; }
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId, groupId }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setExplanation(data.explanation);
    } catch {
      setExplanation("Could not generate explanation. Check that OPENAI_API_KEY is set in .env.");
    } finally {
      setLoadingExplanation(false);
    }
  };

  /* ── Seed demo participants ── */
  const seedParticipants = async () => {
    setSeeding(true);
    try {
      const res = await fetch(`/api/events/${id}/seed`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to seed");
      await fetchEvent();
      await fetchViz();
    } catch { /* ignore */ } finally {
      setSeeding(false);
    }
  };

  /* ── Save settings ── */
  const saveSettings = async (strategy: string, groupSize: number) => {
    setSaving(true);
    try {
      await fetch(`/api/events/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchingStrategy: strategy, groupSize }),
      });
      await fetchEvent();
    } catch { /* ignore */ } finally {
      setSaving(false);
    }
  };

  /* ── Handle lasso group creation ── */
  const handleLassoGroup = (memberIds: string[]) => {
    if (memberIds.length === 0) return;
    const groupNum = manualGroups.length + 1;
    const names = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta", "Iota", "Kappa"];
    setManualGroups(prev => [...prev, {
      id: `manual-${Date.now()}`,
      name: `Team ${names[(groupNum - 1) % names.length]}`,
      members: memberIds,
    }]);
  };

  /* ── Save manual groups to DB ── */
  const saveManualGroups = async () => {
    if (!event || manualGroups.length === 0) return;
    setMatching(true);
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id, manualGroups }),
      });
      if (!res.ok) throw new Error("Failed to save groups");
      setManualGroups([]);
      setDrawMode(false);
      await fetchEvent();
      await fetchViz();
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setMatching(false);
    }
  };

  /* ── Copy join link ── */
  const copyJoinLink = () => {
    const url = `${window.location.origin}/event/${id}/join`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  /* ── Transform viz groups for Visualization component ── */
  const vizGroups =
    vizData?.groups?.map((g) => ({
      id: g.id,
      name: g.name,
      members: g.members.map((m) => m.participantId),
    })) ?? [];

  /* ── Loading state ── */
  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--surface)",
        }}
      >
        <div style={{ textAlign: "center" }} className="animate-fade-in">
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
            <Spinner />
          </div>
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            Loading event...
          </p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  /* ── Error state ── */
  if (error && !event) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "var(--surface)",
          padding: 24,
        }}
      >
        <div
          className="card animate-fade-in"
          style={{ textAlign: "center", maxWidth: 400, width: "100%" }}
        >
          <div style={{ fontSize: 48, marginBottom: 16 }}>:(</div>
          <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
            Event not found
          </h2>
          <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 20 }}>
            This event may have been removed or the link is incorrect.
          </p>
          <Link href="/" className="btn btn-secondary" style={{ fontSize: 14 }}>
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (!event) return null;

  const joinUrl = typeof window !== "undefined"
    ? `${window.location.origin}/event/${id}/join`
    : `/event/${id}/join`;

  const statusInfo = STATUS_LABELS[event.status] ?? STATUS_LABELS.draft;
  const canMatch = event.participants.length >= event.groupSize;

  return (
    <div
      style={{ minHeight: "100vh", background: "var(--surface)" }}
      className="bg-grid"
    >
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>

      {/* ── Top bar ── */}
      <nav
        className="glass"
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1280,
            margin: "0 auto",
            padding: "0 24px",
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16, minWidth: 0 }}>
            <Link
              href="/"
              className="btn btn-ghost"
              style={{
                padding: "8px",
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
              }}
              aria-label="Back"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M19 12H5" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </Link>
            <h1
              className="gradient-text"
              style={{
                fontSize: 20,
                fontWeight: 700,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {event.name}
            </h1>
            <span className={statusInfo.className} style={{ flexShrink: 0 }}>
              {statusInfo.label}
            </span>
          </div>

          <button
            className="btn btn-secondary"
            onClick={copyJoinLink}
            style={{
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexShrink: 0,
            }}
          >
            {copied ? (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--success, #22C55E)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Copied!
              </>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                Copy Link
              </>
            )}
          </button>
        </div>
      </nav>

      {/* ── Stats bar ── */}
      <div
        style={{
          maxWidth: 1280,
          margin: "0 auto",
          padding: "24px 24px 0",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 12,
          }}
        >
          {[
            {
              label: "Participants",
              value: event.participants.length,
              icon: (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              ),
            },
            {
              label: "Questions",
              value: event.questions.length,
              icon: (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
              ),
            },
            {
              label: "Groups",
              value: event.groups.length,
              icon: (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                </svg>
              ),
            },
            {
              label: "Status",
              value: statusInfo.label,
              icon: (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              ),
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="card"
              style={{ padding: "16px 20px" }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                {stat.icon}
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--text-muted)",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    fontWeight: 500,
                  }}
                >
                  {stat.label}
                </span>
              </div>
              <span
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: "var(--text)",
                }}
              >
                {stat.value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Main content ── */}
      <div
        style={{
          maxWidth: 1280,
          margin: "0 auto",
          padding: "24px",
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: 24,
        }}
        className="dashboard-grid"
      >
        {/* Left column: Visualization + Participant list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24, gridArea: "left" }}>
          {/* Visualization card */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: "var(--text)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <circle cx="12" cy="12" r="4" />
                  <line x1="4.93" y1="4.93" x2="9.17" y2="9.17" />
                  <line x1="14.83" y1="14.83" x2="19.07" y2="19.07" />
                  <line x1="14.83" y1="9.17" x2="19.07" y2="4.93" />
                  <line x1="4.93" y1="19.07" x2="9.17" y2="14.83" />
                </svg>
                Participant Map
              </h2>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {vizData?.participants.length ?? 0} plotted
                </span>
                {event.groups.length > 0 && (
                  <div style={{ display: "flex", borderRadius: 8, overflow: "hidden", border: "1px solid var(--border)" }}>
                    <button
                      onClick={() => setViewMode("grouped")}
                      style={{
                        padding: "4px 10px",
                        fontSize: 11,
                        fontWeight: 600,
                        border: "none",
                        cursor: "pointer",
                        background: viewMode === "grouped" ? "var(--primary)" : "white",
                        color: viewMode === "grouped" ? "white" : "var(--text-muted)",
                        transition: "all 0.15s ease",
                      }}
                    >
                      Grouped
                    </button>
                    <button
                      onClick={() => setViewMode("umap")}
                      style={{
                        padding: "4px 10px",
                        fontSize: 11,
                        fontWeight: 600,
                        border: "none",
                        borderLeft: "1px solid var(--border)",
                        cursor: "pointer",
                        background: viewMode === "umap" ? "var(--primary)" : "white",
                        color: viewMode === "umap" ? "white" : "var(--text-muted)",
                        transition: "all 0.15s ease",
                      }}
                    >
                      Original
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div style={{ position: "relative" }}>
              {vizData && vizData.participants.length > 0 ? (
                <Visualization
                  participants={vizData.participants}
                  groups={drawMode ? manualGroups : vizGroups}
                  drawMode={drawMode}
                  onLassoComplete={handleLassoGroup}
                  onParticipantClick={handleParticipantClick}
                  onGroupClick={handleGroupClick}
                />
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    aspectRatio: "1 / 1",
                    color: "var(--text-muted)",
                    fontSize: 14,
                  }}
                >
                  {event.participants.length === 0
                    ? "No participants yet. Share the join link to get started."
                    : "Loading visualization..."}
                </div>
              )}
            </div>
          </div>

          {/* Participant list */}
          <div className="card" style={{ padding: 0, overflow: "hidden" }}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border)",
              }}
            >
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: "var(--text)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                </svg>
                Participants
              </h2>
            </div>
            {event.participants.length === 0 ? (
              <div
                style={{
                  padding: "40px 20px",
                  textAlign: "center",
                  color: "var(--text-muted)",
                  fontSize: 14,
                }}
              >
                No participants have joined yet.
              </div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 14,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid var(--border)",
                      }}
                    >
                      <th
                        style={{
                          padding: "10px 20px",
                          textAlign: "left",
                          fontSize: 12,
                          fontWeight: 500,
                          color: "var(--text-muted)",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        Name
                      </th>
                      <th
                        style={{
                          padding: "10px 20px",
                          textAlign: "left",
                          fontSize: 12,
                          fontWeight: 500,
                          color: "var(--text-muted)",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        Group
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {event.participants.map((p) => {
                      const pGroup = event.groups.find((g) => g.members.some((m) => m.participantId === p.id));
                      return (
                        <tr
                          key={p.id}
                          onClick={() => {
                            if (pGroup) {
                              handleGroupClick(pGroup.id);
                              handleParticipantClick(p.id);
                            }
                          }}
                          style={{
                            borderBottom: "1px solid var(--border)",
                            cursor: pGroup ? "pointer" : "default",
                            background: selectedParticipantId === p.id ? "var(--primary-light)" : undefined,
                            transition: "background 0.15s ease",
                          }}
                          onMouseEnter={(e) => { if (pGroup) e.currentTarget.style.background = selectedParticipantId === p.id ? "var(--primary-light)" : "var(--bg-alt)"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = selectedParticipantId === p.id ? "var(--primary-light)" : ""; }}
                        >
                          <td style={{ padding: "12px 20px", color: "var(--text)", fontWeight: 500 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                              <div style={{
                                width: 28, height: 28, borderRadius: "50%",
                                background: selectedParticipantId === p.id ? "var(--primary)" : "var(--primary-light)",
                                color: selectedParticipantId === p.id ? "white" : "var(--primary)",
                                display: "flex", alignItems: "center", justifyContent: "center",
                                fontSize: 12, fontWeight: 600, flexShrink: 0,
                              }}>
                                {p.name.charAt(0).toUpperCase()}
                              </div>
                              {p.name}
                            </div>
                          </td>
                          <td style={{ padding: "12px 20px", color: "var(--text-muted)" }}>
                            {pGroup ? (
                              <span className="badge badge-primary" style={{ fontSize: 10 }}>{pGroup.name}</span>
                            ) : (
                              p.email || "--"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Share, Matching Controls, Groups */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24, gridArea: "right" }}>
          {/* Share section */}
          <div className="card">
            <h2
              style={{
                fontSize: 16,
                fontWeight: 600,
                color: "var(--text)",
                marginBottom: 12,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
              Share Join Link
            </h2>
            <p
              style={{
                fontSize: 13,
                color: "var(--text-muted)",
                marginBottom: 12,
                lineHeight: 1.5,
              }}
            >
              Send this link to participants so they can join and fill out the questionnaire.
            </p>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
              }}
            >
              <div
                className="input"
                style={{
                  flex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  fontSize: 13,
                  color: "var(--text-muted)",
                  cursor: "text",
                  userSelect: "all",
                }}
              >
                {joinUrl}
              </div>
              <button
                className="btn btn-primary"
                onClick={copyJoinLink}
                style={{ flexShrink: 0, fontSize: 13 }}
              >
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            {/* Seed demo participants button */}
            <button
              className="btn btn-secondary"
              onClick={seedParticipants}
              disabled={seeding}
              style={{ width: "100%", marginTop: 12, fontSize: 13, fontWeight: 600, padding: "10px 16px" }}
            >
              {seeding ? (
                <><Spinner size={16} /> Adding...</>
              ) : (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Add 60 Demo Participants
                </>
              )}
            </button>
          </div>

          {/* Matching Controls */}
          <div className="card">
            <div style={{ fontSize: 16, fontWeight: 600, color: "var(--text)", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              Matching Controls
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "var(--text-muted)", marginBottom: 6 }}>Strategy</label>
                <select
                  className="input"
                  value={editStrategy ?? event.matchingStrategy}
                  onChange={(e) => {
                    setEditStrategy(e.target.value);
                    saveSettings(e.target.value, editGroupSize ?? event.groupSize);
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <option value="complementary">Complementary — maximize diversity</option>
                  <option value="similar">Similar — group alike</option>
                  <option value="balanced">Balanced — even distribution</option>
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: "var(--text-muted)", marginBottom: 6 }}>Group Size</label>
                <input
                  type="number"
                  className="input"
                  min={2}
                  max={20}
                  value={editGroupSize ?? event.groupSize}
                  onChange={(e) => {
                    const val = Math.max(2, parseInt(e.target.value) || 2);
                    setEditGroupSize(val);
                    saveSettings(editStrategy ?? event.matchingStrategy, val);
                  }}
                />
              </div>
            </div>

            {saving && (
              <div style={{ fontSize: 12, color: "var(--primary)", marginTop: 8 }}>Saving...</div>
            )}

            {!canMatch && event.participants.length > 0 && (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 12, lineHeight: 1.5 }}>
                Need at least {editGroupSize ?? event.groupSize} participants to run matching. Currently have {event.participants.length}.
              </div>
            )}

            {matchError && (
              <div style={{ fontSize: 13, color: "var(--danger)", marginTop: 12 }}>{matchError}</div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16 }}>
              <button
                className="btn btn-primary glow"
                onClick={runMatching}
                disabled={!canMatch || matching}
                style={{
                  width: "100%",
                  padding: "12px 20px",
                  fontSize: 14,
                  fontWeight: 600,
                  opacity: !canMatch || matching ? 0.5 : 1,
                  cursor: !canMatch || matching ? "not-allowed" : "pointer",
                }}
              >
                {matching ? (
                  <><Spinner size={18} /> Running...</>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                    Auto Match
                  </>
                )}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => { setDrawMode(!drawMode); setManualGroups([]); }}
                disabled={event.participants.length < 2}
                style={{
                  width: "100%",
                  padding: "12px 20px",
                  fontSize: 14,
                  fontWeight: 600,
                  opacity: event.participants.length < 2 ? 0.5 : 1,
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19l7-7 3 3-7 7-3-3z" />
                  <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
                  <path d="M2 2l7.586 7.586" />
                  <circle cx="11" cy="11" r="2" />
                </svg>
                {drawMode ? "Exit Draw Mode" : "Draw Groups Manually"}
              </button>
            </div>
          </div>

          {/* Manual groups pending save */}
          {drawMode && manualGroups.length > 0 && (
            <div className="card" style={{ borderColor: "var(--primary)", borderWidth: 2 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: "var(--text)" }}>
                Drawn Groups ({manualGroups.length})
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
                {manualGroups.map((g, i) => (
                  <div key={g.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderRadius: 10, background: "var(--bg-alt)", border: "1px solid var(--border)" }}>
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{g.name}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{g.members.length} members</span>
                      <button
                        onClick={() => setManualGroups(prev => prev.filter((_, idx) => idx !== i))}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 16, padding: 0, lineHeight: 1 }}
                      >
                        &times;
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <button
                className="btn btn-primary glow"
                onClick={saveManualGroups}
                disabled={matching}
                style={{ width: "100%", padding: "12px 20px", fontSize: 14, fontWeight: 600 }}
              >
                Save Groups
              </button>
            </div>
          )}

          {/* Groups section */}
          {event.groups.length > 0 && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 600, color: "var(--text)", marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                </svg>
                Groups ({event.groups.length})
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {event.groups.map((group) => {
                  const isSelected = selectedGroupId === group.id;
                  return (
                    <div key={group.id}>
                      {/* Group card */}
                      <div
                        className="card"
                        onClick={() => isSelected ? (setSelectedGroupId(null), setGroupDetail(null), setExplanation(null), setSelectedParticipantId(null)) : handleGroupClick(group.id)}
                        style={{
                          padding: "14px 18px",
                          cursor: "pointer",
                          borderColor: isSelected ? "var(--primary)" : undefined,
                          boxShadow: isSelected ? "0 0 0 2px rgba(108, 71, 255, 0.15)" : undefined,
                          borderBottomLeftRadius: isSelected ? 0 : undefined,
                          borderBottomRightRadius: isSelected ? 0 : undefined,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                          <span style={{ fontSize: 14, fontWeight: 600 }}>{group.name}</span>
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {group.members.length} members
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 4, marginTop: 8, flexWrap: "wrap" }}>
                          {group.members.slice(0, 8).map((m) => (
                            <div key={m.participantId} style={{ width: 26, height: 26, borderRadius: "50%", background: "var(--primary-light)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600 }}>
                              {m.participant.name.charAt(0)}
                            </div>
                          ))}
                          {group.members.length > 8 && (
                            <div style={{ width: 26, height: 26, borderRadius: "50%", background: "var(--bg-alt)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "var(--text-muted)" }}>
                              +{group.members.length - 8}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Inline detail panel — appears right below selected group */}
                      {isSelected && (
                        <div style={{
                          border: "1px solid var(--primary)",
                          borderTop: "none",
                          borderBottomLeftRadius: 20,
                          borderBottomRightRadius: 20,
                          padding: "16px 18px",
                          background: "white",
                        }}>
                          {loadingGroupDetail ? (
                            <div style={{ display: "flex", justifyContent: "center", padding: 20 }}><Spinner /></div>
                          ) : groupDetail ? (
                            <div>
                              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14 }}>
                                Click a member for AI analysis
                              </div>

                              {/* Members */}
                              <div style={{ display: "flex", gap: 6, marginBottom: 16, flexWrap: "wrap" }}>
                                {groupDetail.members.map((m) => (
                                  <button
                                    key={m.id}
                                    onClick={(e) => { e.stopPropagation(); handleParticipantClick(m.id); }}
                                    style={{
                                      display: "flex", alignItems: "center", gap: 5,
                                      padding: "5px 9px", borderRadius: 8,
                                      border: `1px solid ${selectedParticipantId === m.id ? "var(--primary)" : "var(--border)"}`,
                                      background: selectedParticipantId === m.id ? "var(--primary-light)" : "white",
                                      cursor: "pointer", fontSize: 11, fontWeight: 500,
                                      color: selectedParticipantId === m.id ? "var(--primary)" : "var(--text)",
                                    }}
                                  >
                                    <div style={{ width: 20, height: 20, borderRadius: "50%", background: "var(--primary-light)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 600 }}>
                                      {m.name.charAt(0)}
                                    </div>
                                    {m.name.split(" ")[0]}
                                  </button>
                                ))}
                              </div>

                              {/* AI Explanation */}
                              {selectedParticipantId && (
                                <div style={{ padding: 14, borderRadius: 10, background: "var(--primary-light)", border: "1px solid rgba(108, 71, 255, 0.12)", marginBottom: 16 }}>
                                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--primary)", marginBottom: 5, textTransform: "uppercase" as const, letterSpacing: "0.06em" }}>
                                    AI Analysis
                                  </div>
                                  {loadingExplanation ? (
                                    <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--text-muted)", fontSize: 12 }}>
                                      <Spinner size={14} /> Analyzing...
                                    </div>
                                  ) : (
                                    <div style={{ fontSize: 12, lineHeight: 1.7, color: "var(--text-secondary)" }}>{explanation}</div>
                                  )}
                                </div>
                              )}

                              {/* Score breakdown */}
                              <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 10, color: "var(--text)" }}>Score Breakdown</div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                {groupDetail.breakdown.map((q) => (
                                  <div key={q.label}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                                      <span style={{ fontSize: 11, fontWeight: 500, color: "var(--text)" }}>{q.label}</span>
                                      <span style={{ fontSize: 10, color: "var(--text-muted)" }}>
                                        {q.type === "slider" ? `spread: ${q.diversity}%` : `diversity: ${q.diversity}%`}
                                      </span>
                                    </div>
                                    <div style={{ height: 3, borderRadius: 2, background: "var(--border)", overflow: "hidden", marginBottom: 6 }}>
                                      <div style={{ height: "100%", borderRadius: 2, width: `${q.diversity}%`, background: q.diversity > 60 ? "var(--success)" : q.diversity > 30 ? "var(--primary)" : "var(--text-subtle)", transition: "width 0.3s ease" }} />
                                    </div>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                                      {q.answers.map((a) => (
                                        <span key={a.participantId} style={{ fontSize: 9, padding: "2px 6px", borderRadius: 5, background: selectedParticipantId === a.participantId ? "var(--primary-light)" : "var(--bg-alt)", color: selectedParticipantId === a.participantId ? "var(--primary)" : "var(--text-muted)", border: "1px solid var(--border)", maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={`${a.name}: ${a.value}`}>
                                          {a.name.split(" ")[0]}: {a.value}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Responsive grid styles */}
      <style>{`
        .dashboard-grid {
          grid-template-areas: "left" "right";
        }
        @media (min-width: 1024px) {
          .dashboard-grid {
            grid-template-columns: 3fr 2fr !important;
            grid-template-areas: "left right" !important;
          }
        }
      `}</style>
    </div>
  );
}
