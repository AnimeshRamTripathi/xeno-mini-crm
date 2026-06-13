import React, { useState, useRef, useEffect } from "react";
import { motion } from "framer-motion";
import styles from "../app/page.module.css";
import { Sparkles, Terminal, CheckCircle2, AlertCircle } from "lucide-react";

interface ChatMessage {
  role: "user" | "model" | "system";
  content: string;
}

interface CopilotProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshStats: () => void;
  onAutofill?: (data: {
    name: string;
    channel: string;
    segmentId: string;
    template: string;
  }) => void;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  executionSteps: {
    id: string;
    label: string;
    status: "pending" | "running" | "success" | "failed";
  }[];
  setExecutionSteps: React.Dispatch<React.SetStateAction<{
    id: string;
    label: string;
    status: "pending" | "running" | "success" | "failed";
  }[]>>;
}

const QUICK_PROMPTS = [
  "Show campaign stats",
  "Suggest segments",
  "Create a coffee SMS campaign",
  "Draft a beauty WhatsApp offer"
];

export default function Copilot({ 
  isOpen, 
  onClose, 
  onRefreshStats, 
  onAutofill, 
  messages, 
  setMessages, 
  executionSteps, 
  setExecutionSteps 
}: CopilotProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Dynamic greetings on mount
  useEffect(() => {
    if (messages.length > 0) return;

    const hour = new Date().getHours();
    let salutation = "Good evening";
    if (hour >= 5 && hour < 12) {
      salutation = "Good morning";
    } else if (hour >= 12 && hour < 17) {
      salutation = "Good afternoon";
    }

    setMessages([
      {
        role: "model",
        content: `${salutation}! I am Aura, your AI CRM assistant. I am here to help you analyze campaign performance, suggest target segments, write message templates, or build automated journeys. How can I help you today?`
      }
    ]);
  }, [messages.length, setMessages]);

  const [isExecuting, setIsExecuting] = useState(false);

  // Auto scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const parseParams = (rawStr: string): Record<string, string> => {
    const params: Record<string, string> = {};
    const parts = rawStr.split(";");
    parts.forEach((p) => {
      const idx = p.indexOf("=");
      if (idx !== -1) {
        const k = p.substring(0, idx).trim();
        const v = p.substring(idx + 1).trim();
        params[k] = v;
      }
    });
    return params;
  };

  const triggerExecutionQueue = async (
    saveMatch: RegExpMatchArray | null,
    createMatch: RegExpMatchArray | null,
    sendMatch: RegExpMatchArray | null,
    journeyMatch: RegExpMatchArray | null
  ) => {
    const stepsList: any[] = [];
    if (saveMatch) stepsList.push({ id: "save_segment", label: "Save Segment to Manager", status: "pending", raw: saveMatch[1] });
    if (createMatch) stepsList.push({ id: "create_campaign", label: "Draft Marketing Campaign", status: "pending", raw: createMatch[1] });
    if (journeyMatch) stepsList.push({ id: "create_journey", label: "Deploy Multi-Channel Journey", status: "pending", raw: journeyMatch[1] });
    if (sendMatch) stepsList.push({ id: "send_campaign", label: "Dispatch Messages to Audience", status: "pending", raw: sendMatch[1] });

    if (stepsList.length === 0) return;

    setExecutionSteps(stepsList);
    setIsExecuting(true);

    let currentSegmentId = "";
    let currentCampaignId = "";

    for (let i = 0; i < stepsList.length; i++) {
      const step = stepsList[i];
      setExecutionSteps(prev => prev.map(s => s.id === step.id ? { ...s, status: "running" } : s));

      try {
        if (step.id === "save_segment") {
          const params = parseParams(step.raw);
          const name = params.name || "AI Segment";
          const description = params.desc || "Segment created by Copilot";
          
          const query: any = {};
          if (params.prefCategory) query.preferredCategory = params.prefCategory;
          if (params.location) query.location = params.location;
          if (params.gender) query.gender = params.gender;
          if (params.minOrders) query.minOrders = parseInt(params.minOrders, 10);
          if (params.minSpend) query.minTotalSpend = parseFloat(params.minSpend);
          if (params.inactiveDays) query.inactiveDays = parseInt(params.inactiveDays, 10);

          const response = await fetch("/api/segments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, description, query: JSON.stringify(query) })
          });
          const result = await response.json();
          if (!result.success) throw new Error(result.error || "Failed to create segment");
          currentSegmentId = result.segment.id;
          
        } else if (step.id === "create_campaign") {
          const params = parseParams(step.raw);
          const name = params.name || "AI Campaign";
          const channel = params.channel || "whatsapp";
          const template = params.template || "Hello {{name}}!";
          
          let segmentId = currentSegmentId;
          if (!segmentId) {
            const segmentName = params.segmentName;
            if (segmentName) {
              const segmentsRes = await fetch("/api/segments").then(r => r.json());
              if (segmentsRes.success) {
                const found = segmentsRes.segments.find((s: any) => s.name.toLowerCase() === segmentName.toLowerCase());
                if (found) segmentId = found.id;
              }
            }
          }

          if (!segmentId) {
            const segmentsRes = await fetch("/api/segments").then(r => r.json());
            if (segmentsRes.success && segmentsRes.segments.length > 0) {
              segmentId = segmentsRes.segments[0].id;
            }
          }

          if (!segmentId) throw new Error("No target segment available");

          const response = await fetch("/api/campaigns", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, segmentId, channel, messageTemplate: template })
          });
          const result = await response.json();
          if (!result.success) throw new Error(result.error || "Failed to create campaign");
          currentCampaignId = result.campaign.id;

        } else if (step.id === "create_journey") {
          const raw = step.raw;
          // Robustly extract JSON steps array using bracket matching
          let steps = "[]";
          const stepsIdx = raw.indexOf("steps=");
          if (stepsIdx !== -1) {
            const startIdx = raw.indexOf("[", stepsIdx);
            if (startIdx !== -1) {
              let depth = 0;
              for (let idx = startIdx; idx < raw.length; idx++) {
                if (raw[idx] === "[") {
                  depth++;
                } else if (raw[idx] === "]") {
                  depth--;
                  if (depth === 0) {
                    steps = raw.substring(startIdx, idx + 1);
                    break;
                  }
                }
              }
            }
          }

          const rawWithoutSteps = steps !== "[]" ? raw.replace(`steps=${steps}`, "") : raw;
          const params = parseParams(rawWithoutSteps);
          const name = params.name || "AI Automation Journey";

          // 1. Create Journey Draft
          const journeyResponse = await fetch("/api/journeys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              trigger: "manual",
              steps
            })
          });
          const journeyResult = await journeyResponse.json();
          if (!journeyResult.success) throw new Error(journeyResult.error || "Failed to create journey");
          const journeyId = journeyResult.journey.id;

          // 2. Resolve target segment ID
          let segmentId = currentSegmentId;
          if (!segmentId) {
            const segmentName = params.segmentName;
            if (segmentName) {
              const segmentsRes = await fetch("/api/segments").then(r => r.json());
              if (segmentsRes.success) {
                const found = segmentsRes.segments.find((s: any) => s.name.toLowerCase() === segmentName.toLowerCase());
                if (found) segmentId = found.id;
              }
            }
          }

          if (!segmentId) {
            const segmentsRes = await fetch("/api/segments").then(r => r.json());
            if (segmentsRes.success && segmentsRes.segments.length > 0) {
              segmentId = segmentsRes.segments[0].id;
            }
          }

          if (!segmentId) throw new Error("No target segment available for journey activation");

          // 3. Activate the journey
          const activateResponse = await fetch("/api/journeys", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              journeyId,
              segmentId
            })
          });
          const activateResult = await activateResponse.json();
          if (!activateResult.success) throw new Error(activateResult.error || "Failed to activate journey");

        } else if (step.id === "send_campaign") {
          const params = parseParams(step.raw);
          let campaignId = currentCampaignId;
          
          if (!campaignId) {
            const campaignName = params.campaignName;
            if (campaignName) {
              const campaignsRes = await fetch("/api/campaigns").then(r => r.json());
              if (campaignsRes.success) {
                const found = campaignsRes.campaigns.find((c: any) => c.name.toLowerCase() === campaignName.toLowerCase());
                if (found) campaignId = found.id;
              }
            }
          }

          if (!campaignId) {
            const campaignsRes = await fetch("/api/campaigns").then(r => r.json());
            if (campaignsRes.success && campaignsRes.campaigns.length > 0) {
              campaignId = campaignsRes.campaigns[0].id;
            }
          }

          if (!campaignId) throw new Error("No campaign available to send");

          const response = await fetch("/api/campaigns/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ campaignId })
          });
          const result = await response.json();
          if (!result.success) throw new Error(result.error || "Failed to send campaign");
        }

        setExecutionSteps(prev => prev.map(s => s.id === step.id ? { ...s, status: "success" } : s));
        onRefreshStats();
        await new Promise(r => setTimeout(r, 1000));

      } catch (err: any) {
        console.error("Execution step failed:", err);
        setExecutionSteps(prev => prev.map(s => s.id === step.id ? { ...s, status: "failed" } : s));
        break;
      }
    }

    setIsExecuting(false);
  };

  const handleSend = async (textToSend: string) => {
    const prompt = textToSend.trim();
    if (!prompt) return;

    const newMsg: ChatMessage = { role: "user", content: prompt };
    const updatedHistory = [...messages, newMsg];
    setMessages(updatedHistory);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          history: updatedHistory.slice(1),
          prompt
        })
      });
      const data = await response.json();
      
      if (data.success && data.reply) {
        let replyText = data.reply;
        
        // Parse [SAVE_SEGMENT: ...] [CREATE_CAMPAIGN: ...] [SEND_CAMPAIGN: ...] [CREATE_JOURNEY: ...]
        const saveSegmentMatch = replyText.match(/\[SAVE_SEGMENT:\s*([^\]]+)\]/);
        const createCampaignMatch = replyText.match(/\[CREATE_CAMPAIGN:\s*([^\]]+)\]/);
        const sendCampaignMatch = replyText.match(/\[SEND_CAMPAIGN:\s*([^\]]+)\]/);
        const createJourneyMatch = replyText.match(/\[CREATE_JOURNEY:\s*([^\]]+)\]/);

        // Strip the command tags
        replyText = replyText
          .replace(/\[SAVE_SEGMENT:[^\]]+\]/g, "")
          .replace(/\[CREATE_CAMPAIGN:[^\]]+\]/g, "")
          .replace(/\[SEND_CAMPAIGN:[^\]]+\]/g, "")
          .replace(/\[CREATE_JOURNEY:[^\]]+\]/g, "")
          .trim();

        // Parse [SET_FIELD: cName=...; cChannel=...; cSegment=...; cTemplate=...]
        const commandMatch = replyText.match(/\[SET_FIELD:\s*([^\]]+)\]/);
        
        if (commandMatch && onAutofill) {
          const commandContent = commandMatch[1];
          const parts = commandContent.split(";");
          
          let name = "";
          let channel = "";
          let segmentId = "";
          let template = "";
          
          parts.forEach((p: string) => {
            const equalIdx = p.indexOf("=");
            if (equalIdx !== -1) {
              const key = p.substring(0, equalIdx).trim();
              const val = p.substring(equalIdx + 1).trim();
              
              if (key === "cName") name = val;
              else if (key === "cChannel") channel = val;
              else if (key === "cSegment") segmentId = val;
              else if (key === "cTemplate") template = val;
            }
          });
          
          if (name || channel || segmentId || template) {
            onAutofill({ name, channel, segmentId, template });
          }
          
          replyText = replyText.replace(/\[SET_FIELD:[^\]]+\]/g, "").trim();
        }

        setMessages((prev) => [...prev, { role: "model", content: replyText }]);
        
        if (saveSegmentMatch || createCampaignMatch || sendCampaignMatch || createJourneyMatch) {
          triggerExecutionQueue(saveSegmentMatch, createCampaignMatch, sendCampaignMatch, createJourneyMatch);
        }

        onRefreshStats();
      } else {
        setMessages((prev) => [...prev, { role: "model", content: "Sorry, I encountered an issue compiling the response. Please try again." }]);
      }
    } catch (err) {
      console.error(err);
      setMessages((prev) => [...prev, { role: "model", content: "Network error. Failed to reach AI services." }]);
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend(input);
  };

  return (
    <motion.div 
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className={styles.chatSidebar} 
      style={{ zIndex: 999 }}
    >
      {/* Header */}
      <div className={styles.chatHeader}>
        <div className={styles.chatTitleContainer}>
          <span className={styles.chatSparkle} style={{ display: "flex", alignItems: "center" }}><Sparkles size={16} /></span>
          <span style={{ fontWeight: 700, color: "white" }}>AURA AI Assistant</span>
        </div>
        <button 
          className={styles.drawerClose} 
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          style={{
            position: "relative",
            zIndex: 110,
            cursor: "pointer",
            background: "none",
            border: "none",
            color: "var(--text-muted)",
            fontSize: "1.8rem",
            padding: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "auto"
          }}
        >
          &times;
        </button>
      </div>

      {/* Message Area */}
      <div className={styles.chatBody}>
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`${styles.chatMessage} ${
              msg.role === "user" ? styles.chatMessageUser : styles.chatMessageModel
            }`}
            style={{ whiteSpace: "pre-line" }}
          >
            {msg.content}
          </div>
        ))}
        {loading && (
          <div className={styles.chatMessageModel} style={{ fontStyle: "italic", opacity: 0.7 }}>
            AI Copilot is thinking...
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Execution Status Panel */}
      {executionSteps.length > 0 && (
        <div 
          className="glass animate-fade-in" 
          style={{ 
            margin: "0 20px 16px 20px", 
            padding: "14px", 
            background: "rgba(4, 10, 12, 0.95)",
            border: "1px solid var(--border-light)",
            borderRadius: "8px",
            display: "flex",
            flexDirection: "column",
            gap: "10px"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              ⚡ AI-CRM Operations Console
            </span>
            {isExecuting ? (
              <span style={{ fontSize: "0.7rem", color: "var(--secondary)", fontStyle: "italic" }}>Running...</span>
            ) : (
              <button 
                onClick={() => setExecutionSteps([])} 
                style={{ background: "none", border: "none", color: "var(--text-dimmed)", cursor: "pointer", fontSize: "0.7rem" }}
              >
                Clear
              </button>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontFamily: "var(--font-mono)", fontSize: "0.7rem" }}>
            {executionSteps.map((step) => (
              <div key={step.id} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span>
                  {step.status === "pending" && "⚪"}
                  {step.status === "running" && "⏳"}
                  {step.status === "success" && "🟢"}
                  {step.status === "failed" && "🔴"}
                </span>
                <span 
                  style={{ 
                    color: step.status === "success" ? "#fff" : step.status === "running" ? "var(--secondary)" : "var(--text-muted)",
                    fontWeight: step.status === "running" ? "bold" : "normal"
                  }}
                >
                  {step.label}
                </span>
                <span style={{ marginLeft: "auto", fontSize: "0.65rem", color: "var(--text-dimmed)" }}>
                  {step.status === "pending" && "queued"}
                  {step.status === "running" && "processing..."}
                  {step.status === "success" && "completed"}
                  {step.status === "failed" && "failed"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Suggestions Pills */}
      {messages.length === 1 && !loading && (
        <div style={{ padding: "0 20px 10px 20px", display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {QUICK_PROMPTS.map((prompt, i) => (
            <button
              key={i}
              onClick={() => handleSend(prompt)}
              className={styles.badge}
              style={{ 
                background: "rgba(139, 92, 246, 0.08)", 
                color: "var(--primary-hover)", 
                border: "1px solid rgba(139, 92, 246, 0.2)",
                cursor: "pointer",
                padding: "6px 12px"
              }}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input Area */}
      <form onSubmit={handleFormSubmit} className={styles.chatInputArea}>
        <input 
          type="text" 
          placeholder="Ask Copilot anything..." 
          className={styles.chatInput}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
        />
        <button 
          type="submit" 
          className={`${styles.btn} ${styles.btnPrimary}`} 
          style={{ padding: "0 16px", height: "40px" }}
          disabled={loading}
        >
          Send
        </button>
      </form>
    </motion.div>
  );
}
