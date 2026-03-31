"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/* ── Animated network background ── */
function NetworkBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    let width = 0;
    let height = 0;
    let animId = 0;

    interface Node {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
    }

    const nodes: Node[] = [];
    const nodeCount = 40;

    const resize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    const init = () => {
      resize();
      nodes.length = 0;
      for (let i = 0; i < nodeCount; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.3,
          vy: (Math.random() - 0.5) * 0.3,
          r: Math.random() * 2.5 + 1.5,
        });
      }
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Update positions
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;
      }

      // Draw connections
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 160) {
            const alpha = (1 - dist / 160) * 0.08;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.strokeStyle = `rgba(108, 71, 255, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw nodes
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(108, 71, 255, ${0.12 + n.r * 0.04})`;
        ctx.fill();
      }

      animId = requestAnimationFrame(draw);
    };

    init();
    draw();
    window.addEventListener("resize", () => { resize(); });

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        opacity: 0.7,
      }}
    />
  );
}

/* ── Step card ── */
function StepCard({ emoji, number, title, description }: { emoji: string; number: string; title: string; description: string }) {
  const gradient = "linear-gradient(135deg, #6C47FF 0%, #9F7AFF 100%)";
  const bgColor = "rgba(108, 71, 255, 0.06)";

  return (
    <div
      style={{
        background: "white",
        border: "1px solid var(--border)",
        borderRadius: 20,
        padding: 0,
        overflow: "hidden",
        position: "relative",
        boxShadow: "0 2px 16px rgba(0,0,0,0.04)",
        transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = "0 8px 40px rgba(0,0,0,0.08)";
        e.currentTarget.style.transform = "translateY(-3px)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = "0 2px 16px rgba(0,0,0,0.04)";
        e.currentTarget.style.transform = "translateY(0)";
      }}
    >
      {/* Colored top accent bar */}
      <div style={{ height: 4, background: gradient }} />

      <div style={{ padding: "32px 32px 36px" }}>
        {/* Icon + step number */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 28 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: bgColor,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
            }}
          >
            {emoji}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-subtle)", letterSpacing: "0.08em", textTransform: "uppercase" as const, marginBottom: 2 }}>
              Step {number}
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.02em" }}>
              {title}
            </div>
          </div>
        </div>

        <p style={{ fontSize: 15, lineHeight: 1.75, color: "var(--text-muted)" }}>
          {description}
        </p>
      </div>
    </div>
  );
}

/* ── Feature card ── */
function FeatureCard({ emoji, title, description, accentColor }: { emoji: string; title: string; description: string; accentColor: string }) {
  return (
    <div
      style={{
        background: "white",
        border: "1px solid var(--border)",
        borderRadius: 20,
        padding: "36px 32px",
        position: "relative",
        overflow: "hidden",
        transition: "all 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
        boxShadow: "0 2px 16px rgba(0,0,0,0.04)",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = "0 8px 40px rgba(0,0,0,0.08)";
        e.currentTarget.style.transform = "translateY(-3px)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = "0 2px 16px rgba(0,0,0,0.04)";
        e.currentTarget.style.transform = "translateY(0)";
      }}
    >
      {/* Subtle gradient background accent */}
      <div style={{
        position: "absolute",
        top: -60,
        right: -60,
        width: 160,
        height: 160,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${accentColor}12, transparent 70%)`,
        pointerEvents: "none",
      }} />

      <div style={{ position: "relative" }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            background: `${accentColor}10`,
            border: `1px solid ${accentColor}18`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 24,
            fontSize: 28,
          }}
        >
          {emoji}
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 10, color: "var(--text)", letterSpacing: "-0.01em" }}>
          {title}
        </div>
        <div style={{ fontSize: 15, lineHeight: 1.75, color: "var(--text-muted)" }}>
          {description}
        </div>
      </div>
    </div>
  );
}

/* ── Page ── */
export default function LandingPage() {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div style={{ minHeight: "100vh", overflow: "hidden" }}>
      {/* ── Nav ── */}
      <nav
        className="glass"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 100,
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            padding: "0 32px",
            height: 64,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Link
            href="/"
            style={{
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: "-0.03em",
              textDecoration: "none",
            }}
            className="gradient-text"
          >
            Cluster
          </Link>
          <Link href="/event/new" className="btn btn-primary" style={{ fontSize: 13 }}>
            Create Event
          </Link>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section
        style={{
          position: "relative",
          paddingTop: 160,
          paddingBottom: 120,
          overflow: "hidden",
        }}
      >
        {mounted && <NetworkBackground />}

        {/* Gradient overlay at bottom */}
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: 200,
            background: "linear-gradient(to top, white, transparent)",
            pointerEvents: "none",
            zIndex: 1,
          }}
        />

        <div
          style={{
            position: "relative",
            zIndex: 2,
            maxWidth: 800,
            margin: "0 auto",
            padding: "0 32px",
            textAlign: "center",
            opacity: mounted ? 1 : 0,
            transform: mounted ? "translateY(0)" : "translateY(20px)",
            transition: "all 0.8s cubic-bezier(0.16, 1, 0.3, 1)",
          }}
        >
          <div style={{ marginBottom: 28 }}>
            <span className="badge badge-primary" style={{ fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              Intelligent Group Matching
            </span>
          </div>

          <div
            style={{
              fontSize: "clamp(44px, 6vw, 76px)",
              fontWeight: 900,
              lineHeight: 1.05,
              letterSpacing: "-0.04em",
              marginBottom: 28,
              color: "var(--text)",
            }}
          >
            Match People.
            <br />
            <span className="gradient-text">Build Perfect Teams.</span>
          </div>

          <p
            style={{
              fontSize: "clamp(16px, 2vw, 20px)",
              lineHeight: 1.7,
              color: "var(--text-muted)",
              maxWidth: 560,
              margin: "0 auto 44px",
            }}
          >
            Create events, gather participant responses, and let smart algorithms
            form optimally balanced groups — visualized beautifully.
          </p>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, flexWrap: "wrap" }}>
            <Link href="/event/new" className="btn btn-primary btn-lg glow">
              Get Started
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </Link>
            <a href="#how-it-works" className="btn btn-secondary btn-lg">
              Learn More
            </a>
          </div>

          {/* Hero visual — mock cluster preview */}
          <div
            style={{
              marginTop: 72,
              position: "relative",
              maxWidth: 700,
              marginLeft: "auto",
              marginRight: "auto",
            }}
          >
            <div
              style={{
                background: "white",
                border: "1px solid var(--border)",
                borderRadius: 20,
                padding: 6,
                boxShadow: "0 20px 80px rgba(108, 71, 255, 0.08), 0 4px 24px rgba(0,0,0,0.04)",
              }}
            >
              <div
                style={{
                  background: "var(--bg-alt)",
                  borderRadius: 16,
                  padding: "28px 32px 32px",
                  position: "relative",
                  overflow: "hidden",
                  minHeight: 280,
                }}
              >
                {/* Mock toolbar */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#FF5F57" }} />
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#FEBC2E" }} />
                    <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#28C840" }} />
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)", fontWeight: 500 }}>Participant Map</div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <span className="badge-outline badge" style={{ fontSize: 10 }}>12 people</span>
                    <span className="badge badge-primary" style={{ fontSize: 10 }}>3 groups</span>
                  </div>
                </div>

                {/* Mock cluster nodes */}
                <svg viewBox="0 0 600 200" style={{ width: "100%", height: "auto" }}>
                  {/* Group 1 hull */}
                  <ellipse cx="130" cy="100" rx="100" ry="75" fill="rgba(108, 71, 255, 0.05)" stroke="rgba(108, 71, 255, 0.15)" strokeWidth="1.5" />
                  {/* Group 2 hull */}
                  <ellipse cx="360" cy="80" rx="90" ry="60" fill="rgba(108, 71, 255, 0.04)" stroke="rgba(108, 71, 255, 0.12)" strokeWidth="1.5" />
                  {/* Group 3 hull */}
                  <ellipse cx="480" cy="150" rx="80" ry="50" fill="rgba(108, 71, 255, 0.03)" stroke="rgba(108, 71, 255, 0.10)" strokeWidth="1.5" />

                  {/* Connection lines */}
                  <line x1="100" y1="70" x2="130" y2="100" stroke="rgba(108, 71, 255, 0.12)" strokeWidth="1" />
                  <line x1="160" y1="80" x2="130" y2="100" stroke="rgba(108, 71, 255, 0.12)" strokeWidth="1" />
                  <line x1="110" y1="130" x2="130" y2="100" stroke="rgba(108, 71, 255, 0.12)" strokeWidth="1" />
                  <line x1="170" y1="120" x2="130" y2="100" stroke="rgba(108, 71, 255, 0.12)" strokeWidth="1" />

                  <line x1="330" y1="60" x2="360" y2="80" stroke="rgba(108, 71, 255, 0.10)" strokeWidth="1" />
                  <line x1="390" y1="70" x2="360" y2="80" stroke="rgba(108, 71, 255, 0.10)" strokeWidth="1" />
                  <line x1="350" y1="110" x2="360" y2="80" stroke="rgba(108, 71, 255, 0.10)" strokeWidth="1" />

                  <line x1="460" y1="130" x2="480" y2="150" stroke="rgba(108, 71, 255, 0.08)" strokeWidth="1" />
                  <line x1="510" y1="140" x2="480" y2="150" stroke="rgba(108, 71, 255, 0.08)" strokeWidth="1" />
                  <line x1="470" y1="170" x2="480" y2="150" stroke="rgba(108, 71, 255, 0.08)" strokeWidth="1" />

                  {/* Group 1 nodes */}
                  <circle cx="100" cy="70" r="16" fill="#6C47FF" opacity="0.9" />
                  <text x="100" y="74" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">A</text>
                  <circle cx="160" cy="80" r="16" fill="#6C47FF" opacity="0.9" />
                  <text x="160" y="84" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">M</text>
                  <circle cx="110" cy="130" r="16" fill="#6C47FF" opacity="0.9" />
                  <text x="110" y="134" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">K</text>
                  <circle cx="170" cy="120" r="16" fill="#6C47FF" opacity="0.9" />
                  <text x="170" y="124" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">R</text>

                  {/* Group 2 nodes */}
                  <circle cx="330" cy="60" r="16" fill="#8B6FFF" opacity="0.9" />
                  <text x="330" y="64" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">S</text>
                  <circle cx="390" cy="70" r="16" fill="#8B6FFF" opacity="0.9" />
                  <text x="390" y="74" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">J</text>
                  <circle cx="350" cy="110" r="16" fill="#8B6FFF" opacity="0.9" />
                  <text x="350" y="114" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">L</text>

                  {/* Group 3 nodes */}
                  <circle cx="460" cy="130" r="16" fill="#A78BFF" opacity="0.9" />
                  <text x="460" y="134" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">T</text>
                  <circle cx="510" cy="140" r="16" fill="#A78BFF" opacity="0.9" />
                  <text x="510" y="144" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">D</text>
                  <circle cx="470" cy="170" r="16" fill="#A78BFF" opacity="0.9" />
                  <text x="470" y="174" textAnchor="middle" fill="white" fontSize="11" fontWeight="600">P</text>

                  {/* Outlier nodes */}
                  <circle cx="250" cy="140" r="14" fill="#A0A0B0" opacity="0.4" />
                  <text x="250" y="144" textAnchor="middle" fill="white" fontSize="10" fontWeight="600">?</text>
                  <circle cx="280" cy="40" r="14" fill="#A0A0B0" opacity="0.4" />
                  <text x="280" y="44" textAnchor="middle" fill="white" fontSize="10" fontWeight="600">?</text>

                  {/* Group labels */}
                  <text x="130" y="160" textAnchor="middle" fill="var(--primary)" fontSize="10" fontWeight="600" opacity="0.6">Team Alpha</text>
                  <text x="360" y="135" textAnchor="middle" fill="#6C47FF" fontSize="10" fontWeight="600" opacity="0.5">Team Beta</text>
                  <text x="480" y="195" textAnchor="middle" fill="#6C47FF" fontSize="10" fontWeight="600" opacity="0.4">Team Gamma</text>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section
        id="how-it-works"
        style={{
          padding: "100px 32px",
          background: "var(--bg-alt)",
        }}
      >
        <div style={{ maxWidth: 1120, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" as const, color: "var(--primary)", marginBottom: 16 }}>
              How It Works
            </div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.03em", color: "var(--text)", marginBottom: 16 }}>
              Three simple steps
            </div>
            <div style={{ fontSize: 17, lineHeight: 1.7, color: "var(--text-muted)", maxWidth: 500, margin: "0 auto" }}>
              From idea to perfectly matched teams in minutes, not hours.
            </div>
          </div>

          <div
            className="stagger"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
              gap: 20,
            }}
          >
            <StepCard
              emoji="🛠️"
              number="1"
              title="Create Your Event"
              description="Name your event, build a custom questionnaire with skills, preferences, sliders — whatever matters for your groups."
            />
            <StepCard
              emoji="🔗"
              number="2"
              title="Share & Gather"
              description="Send participants a simple link. They fill out the form in under 2 minutes — no sign-up, no friction."
            />
            <StepCard
              emoji="✨"
              number="3"
              title="Match & Visualize"
              description="Run the matching algorithm. See participants plotted on an interactive map and explore the groups that form."
            />
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section style={{ padding: "100px 32px" }}>
        <div style={{ maxWidth: 1120, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" as const, color: "var(--primary)", marginBottom: 16 }}>
              Features
            </div>
            <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.03em", color: "var(--text)", marginBottom: 16 }}>
              Everything you need
            </div>
            <div style={{ fontSize: 17, lineHeight: 1.7, color: "var(--text-muted)", maxWidth: 500, margin: "0 auto" }}>
              Powerful capabilities wrapped in a clean, intuitive experience.
            </div>
          </div>

          <div
            className="stagger"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: 20,
            }}
          >
            <FeatureCard
              emoji="🧠"
              accentColor="#6C47FF"
              title="Smart Matching"
              description="Three strategies — complementary, similar, or balanced — with weighted scoring across all dimensions."
            />
            <FeatureCard
              emoji="🗺️"
              accentColor="#6C47FF"
              title="Visual Cluster Map"
              description="See all participants plotted on a 2D canvas using dimensionality reduction. Pan, zoom, and explore."
            />
            <FeatureCard
              emoji="📋"
              accentColor="#6C47FF"
              title="Custom Questionnaires"
              description="Build with text, single/multi-select, and sliders. Weight each question to control its impact on matching."
            />
            <FeatureCard
              emoji="⚡"
              accentColor="#6C47FF"
              title="Real-time Results"
              description="Watch responses come in live. Trigger matching at any time and see groups form instantly on the map."
            />
          </div>

          {/* Responsive override for mobile */}
          <style>{`
            @media (max-width: 640px) {
              .stagger { grid-template-columns: 1fr !important; }
            }
          `}</style>
        </div>
      </section>

      {/* ── CTA ── */}
      <section style={{ padding: "80px 32px 120px" }}>
        <div
          style={{
            maxWidth: 720,
            margin: "0 auto",
            textAlign: "center",
            borderRadius: 28,
            padding: "72px 48px",
            background: "var(--bg-alt)",
            border: "1px solid var(--border)",
            position: "relative",
            overflow: "hidden",
          }}
        >
          {/* Decorative glow */}
          <div
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              width: 400,
              height: 400,
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(108, 71, 255, 0.06), transparent 70%)",
              pointerEvents: "none",
            }}
          />

          <div style={{ position: "relative", zIndex: 1 }}>
            <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-0.03em", marginBottom: 16, lineHeight: 1.15, color: "var(--text)" }}>
              Ready to build your teams?
            </div>
            <div style={{ fontSize: 17, color: "var(--text-muted)", marginBottom: 36, lineHeight: 1.7 }}>
              Create your first event in under a minute. No sign-up required.
            </div>
            <Link href="/event/new" className="btn btn-primary btn-lg glow">
              Create Your Event
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer
        style={{
          padding: "32px",
          borderTop: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <p style={{ fontSize: 13, color: "var(--text-subtle)" }}>
            Built with{" "}
            <span className="gradient-text" style={{ fontWeight: 600 }}>
              Cluster
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
}
