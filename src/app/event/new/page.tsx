"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type QuestionType = "text" | "single_select" | "multi_select" | "slider";

interface Question {
  id: string;
  label: string;
  type: QuestionType;
  options: string[];
  weight: number;
  minLabel: string;
  maxLabel: string;
}

const uid = () => Math.random().toString(36).slice(2, 10);

const DEFAULT_QUESTIONS: Question[] = [
  {
    id: uid(),
    label: "What are your primary skills?",
    type: "multi_select",
    options: ["Frontend", "Backend", "Design", "Data Science", "Product Management", "Marketing"],
    weight: 1.0,
    minLabel: "",
    maxLabel: "",
  },
  {
    id: uid(),
    label: "What role do you prefer?",
    type: "single_select",
    options: ["Leader", "Contributor", "Specialist", "Generalist"],
    weight: 1.0,
    minLabel: "",
    maxLabel: "",
  },
  {
    id: uid(),
    label: "Experience level",
    type: "slider",
    options: [],
    weight: 1.0,
    minLabel: "",
    maxLabel: "",
  },
];

function OptionsPills({ options, onChange }: { options: string[]; onChange: (opts: string[]) => void }) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const value = draft.trim();
    if (value && !options.includes(value)) {
      onChange([...options, value]);
    }
    setDraft("");
  };

  return (
    <div>
      <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-muted)" }}>
        Options
      </label>
      <div className="flex flex-wrap gap-2 mb-2">
        {options.map((opt) => (
          <span key={opt} className="badge badge-primary flex items-center gap-1.5 pr-1.5">
            {opt}
            <button
              type="button"
              onClick={() => onChange(options.filter((o) => o !== opt))}
              className="ml-0.5 rounded-full w-4 h-4 flex items-center justify-center hover:bg-black/5 transition-colors"
              style={{ color: "var(--primary)", fontSize: 14, lineHeight: 1 }}
            >
              &times;
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="input flex-1"
          placeholder="Add an option..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          style={{ fontSize: 13 }}
        />
        <button type="button" onClick={add} className="btn btn-secondary px-3 py-2 text-sm shrink-0">
          +
        </button>
      </div>
    </div>
  );
}

function QuestionCard({
  question,
  index,
  onUpdate,
  onRemove,
}: {
  question: Question;
  index: number;
  onUpdate: (q: Question) => void;
  onRemove: () => void;
}) {
  const showOptions = question.type === "single_select" || question.type === "multi_select";
  const showSlider = question.type === "slider";

  return (
    <div
      className="card relative group"
      style={{
        animation: `fadeIn 0.35s ease-out both`,
        animationDelay: `${index * 0.05}s`,
      }}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="flex flex-col gap-[3px] cursor-grab opacity-30 group-hover:opacity-60 transition-opacity" title="Drag to reorder">
            <span className="block w-4 h-[2px] rounded-full" style={{ background: "var(--text-subtle)" }} />
            <span className="block w-4 h-[2px] rounded-full" style={{ background: "var(--text-subtle)" }} />
            <span className="block w-4 h-[2px] rounded-full" style={{ background: "var(--text-subtle)" }} />
          </div>
          <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "var(--primary)", opacity: 0.7 }}>
            Q{index + 1}
          </span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="btn btn-ghost px-2 py-1 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ color: "var(--danger)" }}
        >
          Remove
        </button>
      </div>

      <div className="mb-4">
        <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>Question</label>
        <input
          className="input"
          placeholder="Enter your question..."
          value={question.label}
          onChange={(e) => onUpdate({ ...question, label: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>Type</label>
          <select
            className="input"
            value={question.type}
            onChange={(e) => onUpdate({ ...question, type: e.target.value as QuestionType })}
            style={{ appearance: "none", cursor: "pointer" }}
          >
            <option value="text">Text</option>
            <option value="single_select">Single Select</option>
            <option value="multi_select">Multi Select</option>
            <option value="slider">Slider</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>
            Weight: <span style={{ color: "var(--primary)" }}>{question.weight.toFixed(1)}</span>
          </label>
          <input
            type="range"
            min={0.1}
            max={3.0}
            step={0.1}
            value={question.weight}
            onChange={(e) => onUpdate({ ...question, weight: parseFloat(e.target.value) })}
            className="w-full mt-2"
            style={{ accentColor: "var(--primary)", height: 4 }}
          />
          <div className="flex justify-between text-[10px] mt-1" style={{ color: "var(--text-subtle)" }}>
            <span>0.1</span>
            <span>3.0</span>
          </div>
        </div>
      </div>

      {showOptions && (
        <OptionsPills
          options={question.options}
          onChange={(opts) => onUpdate({ ...question, options: opts })}
        />
      )}

      {showSlider && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>
              Min label <span style={{ color: "var(--text-subtle)" }}>(optional)</span>
            </label>
            <input className="input" placeholder="e.g. Beginner" value={question.minLabel} onChange={(e) => onUpdate({ ...question, minLabel: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>
              Max label <span style={{ color: "var(--text-subtle)" }}>(optional)</span>
            </label>
            <input className="input" placeholder="e.g. Expert" value={question.maxLabel} onChange={(e) => onUpdate({ ...question, maxLabel: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function CreateEventPage() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupSize, setGroupSize] = useState(4);
  const [matchingStrategy, setMatchingStrategy] = useState("balanced");
  const [questions, setQuestions] = useState<Question[]>(DEFAULT_QUESTIONS);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      { id: uid(), label: "", type: "text", options: [], weight: 1.0, minLabel: "", maxLabel: "" },
    ]);
  };

  const updateQuestion = (id: string, updated: Question) => {
    setQuestions((prev) => prev.map((q) => (q.id === id ? updated : q)));
  };

  const removeQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const handleSubmit = async () => {
    if (!name.trim()) { setError("Please provide an event name."); return; }
    if (questions.length === 0) { setError("Add at least one question."); return; }
    if (questions.some((q) => !q.label.trim())) { setError("Every question must have a label."); return; }

    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        groupSize,
        matchingStrategy,
        questions: questions.map((q, i) => {
          const base: Record<string, unknown> = { label: q.label, type: q.type, weight: q.weight, order: i };
          if (q.type === "single_select" || q.type === "multi_select") {
            base.options = JSON.stringify(q.options);
          }
          if (q.type === "slider") {
            const meta: Record<string, string> = {};
            if (q.minLabel) meta.minLabel = q.minLabel;
            if (q.maxLabel) meta.maxLabel = q.maxLabel;
            if (Object.keys(meta).length) base.options = JSON.stringify(meta);
          }
          return base;
        }),
      };

      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to create event");
      }

      const event = await res.json();
      router.push(`/event/${event.id}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 glass" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="btn btn-ghost px-2 py-1.5 text-sm">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 12L6 8l4-4" />
              </svg>
              Back
            </Link>
            <div className="w-px h-5" style={{ background: "var(--border)" }} />
            <h1 className="text-lg font-semibold gradient-text">Create Event</h1>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-10 flex flex-col gap-8">
        <section className="card animate-fade-in">
          <h2 className="text-base font-semibold mb-6">Event Details</h2>

          <div className="flex flex-col gap-5">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>Event name</label>
              <input className="input" placeholder="e.g. Spring 2026 Hackathon" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>
                Description <span style={{ color: "var(--text-subtle)" }}>(optional)</span>
              </label>
              <textarea className="input" rows={3} placeholder="A short description of your event..." value={description} onChange={(e) => setDescription(e.target.value)} style={{ resize: "vertical", minHeight: 72 }} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>Group size</label>
                <input type="number" className="input" min={2} max={20} value={groupSize} onChange={(e) => setGroupSize(Math.max(2, parseInt(e.target.value) || 2))} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-muted)" }}>Matching strategy</label>
                <select className="input" value={matchingStrategy} onChange={(e) => setMatchingStrategy(e.target.value)} style={{ appearance: "none", cursor: "pointer" }}>
                  <option value="complementary">Complementary -- maximize diversity</option>
                  <option value="similar">Similar -- group alike</option>
                  <option value="balanced">Balanced -- even distribution</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        <section className="card animate-fade-in" style={{ animationDelay: "0.1s" }}>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-base font-semibold">
              Questions
              <span className="ml-2 text-xs font-normal" style={{ color: "var(--text-subtle)" }}>({questions.length})</span>
            </h2>
            <button type="button" onClick={addQuestion} className="btn btn-secondary text-sm px-4 py-2">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M7 1v12M1 7h12" />
              </svg>
              Add Question
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {questions.length === 0 && (
              <div className="text-center py-12 rounded-xl" style={{ border: "1px dashed var(--border)", color: "var(--text-subtle)" }}>
                <p className="text-sm">No questions yet.</p>
                <p className="text-xs mt-1">Click &quot;Add Question&quot; to get started.</p>
              </div>
            )}

            {questions.map((q, i) => (
              <QuestionCard
                key={q.id}
                question={q}
                index={i}
                onUpdate={(updated) => updateQuestion(q.id, updated)}
                onRemove={() => removeQuestion(q.id)}
              />
            ))}
          </div>
        </section>

        {error && (
          <div className="rounded-xl px-4 py-3 text-sm animate-fade-in" style={{ background: "rgba(239, 68, 68, 0.06)", border: "1px solid rgba(239, 68, 68, 0.15)", color: "var(--danger)" }}>
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          className="btn btn-primary w-full py-3.5 text-base glow animate-fade-in"
          style={{ animationDelay: "0.2s", opacity: submitting ? 0.7 : undefined, cursor: submitting ? "wait" : undefined }}
        >
          {submitting ? (
            <>
              <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" opacity="0.25" />
                <path d="M12 2a10 10 0 0 1 10 10" />
              </svg>
              Creating...
            </>
          ) : (
            "Create Event"
          )}
        </button>

        <div className="h-8" />
      </main>
    </div>
  );
}
