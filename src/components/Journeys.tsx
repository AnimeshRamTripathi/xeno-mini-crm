import React, { useState } from "react";
import styles from "../app/page.module.css";
import { Sparkles, MessageSquare, Clock, GitFork, AlertCircle } from "lucide-react";

interface JourneyStep {
  id: string;
  type: "message" | "delay" | "condition";
  channel?: string;
  messageTemplate?: string;
  durationSeconds?: number;
  rule?: "ordered_since_start";
  yes?: JourneyStep[];
  no?: JourneyStep[];
}

interface Journey {
  id: string;
  name: string;
  trigger: string;
  steps: string; // JSON
  status: string;
  createdAt: string;
  totalEnrolled: number;
  stats: {
    active: number;
    completed: number;
    failed: number;
  };
}

interface JourneysProps {
  journeys: Journey[];
  segments: { id: string; name: string; audienceSize: number }[];
  onRefresh: () => void;
}

// Recursive component to render flowchart nodes
function RenderFlowNode({ step }: { step: JourneyStep }) {
  const channelColors: Record<string, string> = {
    whatsapp: "#10b981",
    sms: "#f59e0b",
    email: "#3b82f6",
    rcs: "#8b5cf6"
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative", width: "100%" }}>
      {/* Node Card */}
      <div 
        className={styles.card} 
        style={{ 
          padding: "12px 16px", 
          minWidth: "220px", 
          maxWidth: "300px",
          border: step.type === "condition" ? "1px solid rgba(6, 182, 212, 0.4)" : "1px solid var(--border-light)",
          background: step.type === "condition" ? "rgba(6, 182, 212, 0.05)" : "var(--bg-surface)",
          boxShadow: step.type === "condition" ? "0 0 10px rgba(6, 182, 212, 0.1)" : "var(--shadow-main)",
          borderRadius: step.type === "condition" ? "8px" : "10px",
          textAlign: "center",
          zIndex: 2
        }}
      >
        {step.type === "message" && (
          <div>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: "600", textTransform: "uppercase", marginBottom: "4px", color: channelColors[step.channel || "whatsapp"] }}>
              <MessageSquare size={12} /> {step.channel} Message
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontStyle: "italic", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
              "{step.messageTemplate}"
            </div>
          </div>
        )}

        {step.type === "delay" && (
          <div>
            <div style={{ fontSize: "0.8rem", fontWeight: "700", color: "#f59e0b", marginBottom: "2px", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
              <Clock size={12} /> Time Delay
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              Wait {step.durationSeconds} seconds
            </div>
          </div>
        )}

        {step.type === "condition" && (
          <div>
            <div style={{ fontSize: "0.8rem", fontWeight: "700", color: "#06b6d4", marginBottom: "2px", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px" }}>
              <GitFork size={12} /> Condition Split
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: "500" }}>
              Ordered since journey start?
            </div>
          </div>
        )}
      </div>

      {/* Connectors & Branches */}
      {step.type === "condition" && (
        <div style={{ display: "flex", width: "100%", marginTop: "20px", position: "relative", gap: "40px" }}>
          {/* Connecting line down and split */}
          <div style={{ position: "absolute", top: "-20px", left: "50%", width: "2px", height: "10px", background: "rgba(6, 182, 212, 0.4)" }} />
          {/* Horizontal line spanning between branches */}
          <div style={{ position: "absolute", top: "-10px", left: "25%", width: "50%", height: "2px", background: "rgba(6, 182, 212, 0.4)" }} />
          {/* Vertical line down to YES center */}
          <div style={{ position: "absolute", top: "-10px", left: "25%", width: "2px", height: "18px", background: "rgba(6, 182, 212, 0.4)" }} />
          {/* Vertical line down to NO center */}
          <div style={{ position: "absolute", top: "-10px", left: "75%", width: "2px", height: "18px", background: "rgba(6, 182, 212, 0.4)" }} />
          
          {/* YES branch */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: "0.7rem", color: "#10b981", fontWeight: "700", marginBottom: "8px", border: "1px solid rgba(16,185,129,0.3)", padding: "2px 6px", borderRadius: "4px", background: "rgba(16,185,129,0.05)" }}>YES</div>
            {step.yes && step.yes.map((s, idx) => (
              <React.Fragment key={s.id}>
                {idx > 0 && <div style={{ width: "2px", height: "16px", background: "var(--border-light)" }} />}
                <RenderFlowNode step={s} />
              </React.Fragment>
            ))}
          </div>

          {/* NO branch */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: "0.7rem", color: "#ef4444", fontWeight: "700", marginBottom: "8px", border: "1px solid rgba(239,68,68,0.3)", padding: "2px 6px", borderRadius: "4px", background: "rgba(239,68,68,0.05)" }}>NO</div>
            {step.no && step.no.map((s, idx) => (
              <React.Fragment key={s.id}>
                {idx > 0 && <div style={{ width: "2px", height: "16px", background: "var(--border-light)" }} />}
                <RenderFlowNode step={s} />
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Journeys({ journeys, segments, onRefresh }: JourneysProps) {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [journeyPreview, setJourneyPreview] = useState<{
    name: string;
    trigger: string;
    steps: JourneyStep[];
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [activeSegmentId, setActiveSegmentId] = useState("");
  const [activatingId, setActivatingId] = useState<string | null>(null);

  // 1. Generate Journey with AI
  const handleAiGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setLoading(true);
    setJourneyPreview(null);
    try {
      const response = await fetch("/api/ai/journey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });
      const data = await response.json();
      if (data.success && data.result) {
        setJourneyPreview(data.result);
      } else {
        alert(data.error || "Failed to generate journey");
      }
    } catch (err) {
      console.error(err);
      alert("Network error occurred");
    } finally {
      setLoading(false);
    }
  };

  // 2. Save Journey Draft
  const handleSaveJourney = async () => {
    if (!journeyPreview) return;
    setSaving(true);
    try {
      const response = await fetch("/api/journeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: journeyPreview.name,
          trigger: journeyPreview.trigger,
          steps: JSON.stringify(journeyPreview.steps)
        })
      });
      const data = await response.json();
      if (data.success) {
        onRefresh();
        setJourneyPreview(null);
        setPrompt("");
      } else {
        alert(data.error || "Failed to save journey draft");
      }
    } catch (err) {
      console.error(err);
      alert("Network error saving draft");
    } finally {
      setSaving(false);
    }
  };

  // 3. Activate/Enroll Segment in Journey
  const handleActivate = async (id: string) => {
    if (!activeSegmentId) {
      alert("Please select a target segment to enroll shoppers in this journey!");
      return;
    }

    setActivatingId(id);
    try {
      const response = await fetch("/api/journeys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          journeyId: id,
          segmentId: activeSegmentId
        })
      });
      const data = await response.json();
      if (data.success) {
        alert(data.message);
        onRefresh();
        setActiveSegmentId("");
      } else {
        alert(data.error || "Failed to activate journey");
      }
    } catch (err) {
      console.error(err);
      alert("Network error during activation");
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <div className={styles.animateFadeIn}>
      {/* AI Journey Builder Prompt card */}
      <div className={styles.aiPromptCard}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
          <span>🤖</span>
          <h3 style={{ fontSize: "1.1rem", color: "white", fontWeight: 700 }}>AI Customer Journey Architect</h3>
        </div>
        <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "16px" }}>
          Define marketing journeys in natural language. The AI builds triggers, message dispatches, timers, and database order-history checks automatically.
        </p>

        <form onSubmit={handleAiGenerate} className={styles.aiPromptGrid}>
          <input 
            type="text" 
            placeholder="e.g. Welcome new users via WhatsApp, wait 5s, check if ordered. If yes, say thanks via Email. Else, send SMS coupon..." 
            className={styles.aiPromptInput}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={loading}
          />
          <button 
            type="submit" 
            className={`${styles.btn} ${styles.btnAi}`}
            disabled={loading}
          >
            {loading ? "Designing Flow..." : "Design Journey"}
          </button>
        </form>

        {/* AI Journey preview workflow graph */}
        {journeyPreview && (
          <div className={styles.aiPreviewSection} style={{ marginTop: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div>
                <h4 style={{ color: "white", fontSize: "1.05rem" }}>{journeyPreview.name}</h4>
                <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>Trigger: {journeyPreview.trigger.toUpperCase()}</p>
              </div>
              <button 
                onClick={handleSaveJourney} 
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={saving}
              >
                {saving ? "Saving Draft..." : "Save Journey Draft"}
              </button>
            </div>

            {/* Visual Workflow Graph */}
            <div style={{ 
              display: "flex", 
              flexDirection: "column", 
              alignItems: "center", 
              background: "rgba(0,0,0,0.2)", 
              padding: "24px", 
              borderRadius: "8px", 
              border: "1px solid var(--border-light)",
              position: "relative" 
            }}>
              {/* Trigger Node */}
              <div className={styles.badge} style={{ background: "rgba(139, 92, 246, 0.15)", color: "#c084fc", border: "1px solid rgba(139,92,246,0.3)", padding: "6px 12px", zIndex: 2 }}>
                ⚡ TRIGGER: {journeyPreview.trigger.toUpperCase()}
              </div>

              {journeyPreview.steps.map((step, idx) => (
                <React.Fragment key={step.id}>
                  {/* Vertical connector line */}
                  <div style={{ width: "2px", height: "20px", background: "var(--border-light)", zIndex: 1 }} />
                  <RenderFlowNode step={step} />
                </React.Fragment>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Journeys directory */}
      <h3 style={{ color: "white", fontSize: "1.25rem", marginBottom: "20px" }}>Automated Journeys Dashboard</h3>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {journeys.length > 0 ? (
          journeys.map((j) => {
            let stepsList: JourneyStep[] = [];
            try {
              stepsList = JSON.parse(j.steps);
            } catch (_) {}

            return (
              <div key={j.id} className={styles.card} style={{ padding: "20px", display: "flex", justifyContent: "space-between", gap: "24px" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "6px" }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem" }}>{j.name}</h4>
                    <span 
                      className={`${styles.badge} ${
                        j.status === "draft" ? styles.badgeDraft : styles.badgeCompleted
                      }`}
                    >
                      {j.status.toUpperCase()}
                    </span>
                  </div>
                  
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", display: "flex", gap: "16px", marginBottom: "16px" }}>
                    <span>Trigger: **{j.trigger.toUpperCase()}**</span>
                    <span>Steps: **{stepsList.length} nodes**</span>
                  </div>

                  {/* Inline visual representation of main step sequence */}
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>Sequence:</span>
                    {stepsList.map((st, i) => (
                      <React.Fragment key={st.id}>
                        {i > 0 && <span style={{ color: "var(--text-dimmed)", fontSize: "0.75rem" }}>➔</span>}
                        <span 
                          className={styles.badge}
                          style={{
                            background: st.type === "message" ? "rgba(139,92,246,0.08)" : 
                                        st.type === "delay" ? "rgba(245,158,11,0.08)" : "rgba(6,182,212,0.08)",
                            color: st.type === "message" ? "#c084fc" : 
                                   st.type === "delay" ? "#f59e0b" : "#22d3ee",
                            fontSize: "0.7rem",
                            border: "1px solid rgba(255,255,255,0.03)"
                          }}
                        >
                          {st.type.toUpperCase()}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                {/* Enrollment Stats Card */}
                {j.status === "active" && (
                  <div style={{ width: "160px", background: "rgba(0,0,0,0.15)", padding: "12px", borderRadius: "8px", border: "1px solid var(--border-light)", display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.75rem" }}>
                    <div style={{ fontWeight: 700, color: "white", borderBottom: "1px solid var(--border-light)", paddingBottom: "4px" }}>Enrollments</div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>Active:</span>
                      <span style={{ fontWeight: 600, color: "var(--secondary)" }}>{j.stats.active}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>Done:</span>
                      <span style={{ fontWeight: 600, color: "var(--success)" }}>{j.stats.completed}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ color: "var(--text-muted)" }}>Failed:</span>
                      <span style={{ fontWeight: 600, color: "var(--danger)" }}>{j.stats.failed}</span>
                    </div>
                  </div>
                )}

                {/* Activation Actions */}
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "8px", width: "200px" }}>
                  {j.status === "draft" ? (
                    <>
                      <select 
                        className={styles.filterSelect}
                        style={{ height: "36px", fontSize: "0.8rem" }}
                        value={activeSegmentId}
                        onChange={(e) => setActiveSegmentId(e.target.value)}
                      >
                        <option value="">Select Target Audience...</option>
                        {segments.map((seg) => (
                          <option key={seg.id} value={seg.id}>
                            {seg.name} ({seg.audienceSize})
                          </option>
                        ))}
                      </select>
                      <button 
                        onClick={() => handleActivate(j.id)}
                        className={`${styles.btn} ${styles.btnPrimary}`}
                        style={{ height: "36px", padding: "0 12px", fontSize: "0.8rem" }}
                        disabled={activatingId === j.id}
                      >
                        {activatingId === j.id ? "Activating..." : "🚀 Activate Workflow"}
                      </button>
                    </>
                  ) : (
                    <div style={{ textAlign: "center", color: "var(--success)", fontWeight: 700, fontSize: "0.9rem" }}>
                      🟢 ACTIVE & RUNNING
                    </div>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className={styles.card} style={{ textAlign: "center", padding: "48px", color: "var(--text-dimmed)" }}>
            No customer journeys configured yet. Use the Journey Architect prompt box above to design one!
          </div>
        )}
      </div>
    </div>
  );
}
