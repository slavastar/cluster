"use client";

import { use, useEffect, useState } from "react";

interface Question {
  id: string;
  label: string;
  type: string;
  options: string;
  order: number;
}

interface Event {
  id: string;
  name: string;
  description: string;
  status: string;
  questions: Question[];
  participants: { id: string }[];
}

export default function JoinPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [nameError, setNameError] = useState(false);

  useEffect(() => {
    fetch(`/api/events/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Event not found");
        return res.json();
      })
      .then((data) => {
        setEvent(data);
        const defaults: Record<string, unknown> = {};
        data.questions.forEach((q: Question) => {
          if (q.type === "multi_select") defaults[q.id] = [];
          else if (q.type === "slider") defaults[q.id] = 50;
          else defaults[q.id] = "";
        });
        setAnswers(defaults);
      })
      .catch(() => setError("Event not found"))
      .finally(() => setLoading(false));
  }, [id]);

  const setAnswer = (questionId: string, value: unknown) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const toggleMultiSelect = (questionId: string, option: string) => {
    setAnswers((prev) => {
      const current = (prev[questionId] as string[]) || [];
      const next = current.includes(option)
        ? current.filter((o) => o !== option)
        : [...current, option];
      return { ...prev, [questionId]: next };
    });
  };

  const handleSubmit = async () => {
    if (!name.trim()) { setNameError(true); return; }
    setNameError(false);
    setSubmitting(true);

    const formattedAnswers = event!.questions.map((q) => ({
      questionId: q.id,
      value: JSON.stringify(answers[q.id]),
    }));

    try {
      const res = await fetch("/api/participants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event!.id,
          name: name.trim(),
          email: email.trim() || undefined,
          avatarUrl: avatarUrl.trim() || undefined,
          answers: formattedAnswers,
        }),
      });

      if (!res.ok) throw new Error("Failed to submit");
      setSubmitted(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center animate-fade-in">
          <div
            style={{
              width: 40, height: 40,
              border: "3px solid var(--border)",
              borderTopColor: "var(--primary)",
              borderRadius: "50%",
              margin: "0 auto 16px",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>Loading event...</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      </div>
    );
  }

  if (error && !event) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card animate-fade-in text-center" style={{ maxWidth: 400, width: "100%" }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>:(</div>
          <h2 className="text-xl font-semibold mb-2">Event not found</h2>
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>
            This event may have been removed or the link is incorrect.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card animate-fade-in text-center" style={{ maxWidth: 420, width: "100%" }}>
          <div
            style={{
              width: 64, height: 64, borderRadius: "50%",
              background: "rgba(22, 163, 74, 0.1)",
              display: "flex", alignItems: "center", justifyContent: "center",
              margin: "0 auto 20px",
            }}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--success)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <h1 className="gradient-text" style={{ fontSize: 32, fontWeight: 700, marginBottom: 8 }}>
            You&apos;re in!
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 16, marginBottom: 24 }}>
            Welcome, <span style={{ color: "var(--text)", fontWeight: 500 }}>{name}</span>.
            You&apos;ve joined <span style={{ color: "var(--text)", fontWeight: 500 }}>{event!.name}</span>.
          </p>
          <p style={{ color: "var(--text-subtle)", fontSize: 13 }}>
            Hang tight while everyone else joins. You&apos;ll be matched into a group soon.
          </p>
        </div>
      </div>
    );
  }

  const questions = event!.questions;

  return (
    <div className="min-h-screen" style={{ padding: "40px 16px 80px" }}>
      <div style={{ maxWidth: 560, margin: "0 auto" }} className="stagger">
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <h1 className="gradient-text" style={{ fontSize: 28, fontWeight: 700, marginBottom: 8, lineHeight: 1.2 }}>
            {event!.name}
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 15, marginBottom: 16, lineHeight: 1.5 }}>
            {event!.description}
          </p>
          <span className="badge badge-primary">{event!.participants.length} joined</span>
        </div>

        {/* Participant info */}
        <div className="card" style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 20, display: "flex", alignItems: "center", gap: 8 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            About you
          </h2>

          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: nameError ? "var(--danger)" : "var(--text-muted)" }}>
                Name <span style={{ color: "var(--danger)" }}>*</span>
              </label>
              <input
                className="input"
                placeholder="Your name"
                value={name}
                onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) setNameError(false); }}
                style={nameError ? { borderColor: "var(--danger)" } : undefined}
              />
              {nameError && <p style={{ color: "var(--danger)", fontSize: 12, marginTop: 4 }}>Please enter your name</p>}
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--text-muted)" }}>
                Email <span style={{ color: "var(--text-subtle)", fontWeight: 400 }}>(optional)</span>
              </label>
              <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>

            <div>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 6, color: "var(--text-muted)" }}>
                Avatar URL <span style={{ color: "var(--text-subtle)", fontWeight: 400 }}>(optional)</span>
              </label>
              <input className="input" type="url" placeholder="https://..." value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} />
              <p style={{ color: "var(--text-subtle)", fontSize: 11, marginTop: 4 }}>Paste a link to your photo</p>
            </div>
          </div>
        </div>

        {/* Questions */}
        {questions.map((q, index) => {
          const options: string[] = q.type === "single_select" || q.type === "multi_select"
            ? JSON.parse(q.options || "[]")
            : [];

          return (
            <div className="card" style={{ marginBottom: 20 }} key={q.id}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 16 }}>
                <div style={{
                  minWidth: 28, height: 28, borderRadius: "50%",
                  background: "var(--primary-light)", color: "var(--primary)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 13, fontWeight: 600, flexShrink: 0,
                }}>
                  {index + 1}
                </div>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{q.label}</h3>
                  <p style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                    {q.type === "multi_select" ? "Select all that apply"
                      : q.type === "single_select" ? "Choose one"
                      : q.type === "slider" ? "Drag to set a value"
                      : "Type your answer"}
                  </p>
                </div>
              </div>

              {q.type === "text" && (
                <textarea className="input" rows={3} placeholder="Your answer..."
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  style={{ resize: "vertical", minHeight: 80 }}
                />
              )}

              {q.type === "single_select" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {options.map((opt) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button key={opt} onClick={() => setAnswer(q.id, opt)} style={{
                        display: "flex", alignItems: "center", gap: 12,
                        padding: "12px 16px", borderRadius: 10,
                        border: `1px solid ${selected ? "var(--primary)" : "var(--border)"}`,
                        background: selected ? "var(--primary-light)" : "white",
                        color: selected ? "var(--primary)" : "var(--text)",
                        cursor: "pointer", transition: "all 0.15s ease",
                        fontSize: 14, textAlign: "left", width: "100%",
                      }}>
                        <div style={{
                          width: 18, height: 18, borderRadius: "50%",
                          border: `2px solid ${selected ? "var(--primary)" : "var(--border-hover)"}`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          flexShrink: 0, transition: "all 0.15s ease",
                        }}>
                          {selected && <div style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--primary)" }} />}
                        </div>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {q.type === "multi_select" && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {options.map((opt) => {
                    const selected = ((answers[q.id] as string[]) || []).includes(opt);
                    return (
                      <button key={opt} onClick={() => toggleMultiSelect(q.id, opt)} style={{
                        padding: "8px 16px", borderRadius: 999,
                        border: `1px solid ${selected ? "var(--primary)" : "var(--border)"}`,
                        background: selected ? "var(--primary-light)" : "white",
                        color: selected ? "var(--primary)" : "var(--text-muted)",
                        cursor: "pointer", transition: "all 0.15s ease",
                        fontSize: 13, fontWeight: selected ? 500 : 400,
                      }}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {q.type === "slider" && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>0</span>
                    <span style={{ fontSize: 20, fontWeight: 700, color: "var(--primary)" }}>{answers[q.id] as number}</span>
                    <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>100</span>
                  </div>
                  <input
                    type="range" min={0} max={100}
                    value={(answers[q.id] as number) ?? 50}
                    onChange={(e) => setAnswer(q.id, parseInt(e.target.value, 10))}
                    style={{
                      width: "100%", height: 6,
                      appearance: "none", WebkitAppearance: "none",
                      borderRadius: 3, outline: "none", cursor: "pointer",
                      background: `linear-gradient(to right, var(--primary) 0%, var(--primary) ${answers[q.id] as number}%, var(--border) ${answers[q.id] as number}%, var(--border) 100%)`,
                    }}
                  />
                  <style>{`
                    input[type="range"]::-webkit-slider-thumb {
                      -webkit-appearance: none; appearance: none;
                      width: 22px; height: 22px; border-radius: 50%;
                      background: var(--primary); cursor: pointer;
                      border: 3px solid white;
                      box-shadow: 0 2px 8px rgba(108, 71, 255, 0.3);
                    }
                    input[type="range"]::-moz-range-thumb {
                      width: 22px; height: 22px; border-radius: 50%;
                      background: var(--primary); cursor: pointer;
                      border: 3px solid white;
                      box-shadow: 0 2px 8px rgba(108, 71, 255, 0.3);
                    }
                  `}</style>
                </div>
              )}
            </div>
          );
        })}

        {/* Progress */}
        {questions.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, padding: "0 4px" }}>
            <span style={{ fontSize: 12, color: "var(--text-subtle)", whiteSpace: "nowrap" }}>
              {questions.filter((q) => {
                const val = answers[q.id];
                if (q.type === "multi_select") return (val as string[])?.length > 0;
                if (q.type === "slider") return true;
                return typeof val === "string" && val.trim() !== "";
              }).length}{" "}of {questions.length} answered
            </span>
            <div style={{ flex: 1, height: 4, borderRadius: 2, background: "var(--border)", overflow: "hidden" }}>
              <div style={{
                height: "100%", borderRadius: 2, background: "var(--primary)",
                transition: "width 0.3s ease",
                width: `${(questions.filter((q) => {
                  const val = answers[q.id];
                  if (q.type === "multi_select") return (val as string[])?.length > 0;
                  if (q.type === "slider") return true;
                  return typeof val === "string" && val.trim() !== "";
                }).length / questions.length) * 100}%`,
              }} />
            </div>
          </div>
        )}

        {error && <p style={{ color: "var(--danger)", fontSize: 13, textAlign: "center", marginBottom: 16 }}>{error}</p>}

        <button
          className="btn btn-primary glow"
          onClick={handleSubmit}
          disabled={submitting}
          style={{
            width: "100%", padding: "14px 24px",
            fontSize: 16, fontWeight: 600,
            opacity: submitting ? 0.7 : 1,
            cursor: submitting ? "not-allowed" : "pointer",
          }}
        >
          {submitting ? (
            <>
              <div style={{
                width: 18, height: 18,
                border: "2px solid rgba(255,255,255,0.3)",
                borderTopColor: "#fff", borderRadius: "50%",
                animation: "spin 0.8s linear infinite",
              }} />
              Joining...
            </>
          ) : "Join Event"}
        </button>
      </div>
    </div>
  );
}
