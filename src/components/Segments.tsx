import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "../app/page.module.css";
import { Mail, Phone, MapPin, ShoppingBag, Sparkles, Plus, AlertCircle, Edit, Wand2 } from "lucide-react";

interface Segment {
  id: string;
  name: string;
  description: string | null;
  query: string; // JSON string
  createdAt: string;
  audienceSize: number;
}

interface SegmentsProps {
  segments: Segment[];
  onRefresh: () => void;
}

export default function Segments({ segments, onRefresh }: SegmentsProps) {
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    name: string;
    description: string;
    query: any;
    mongoPipeline?: string;
  } | null>(null);
  const [activePreviewTab, setActivePreviewTab] = useState<"sqlite" | "mongodb">("sqlite");

  // Dynamic lists from DB
  const [categories, setCategories] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/crm/filters")
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setCategories(data.categories || []);
          setCities(data.cities || []);
        }
      })
      .catch(err => console.error("Failed to load crm filters", err));
  }, []);

  // Manual Segment Form State
  const [showManualModal, setShowManualModal] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [prefCategory, setPrefCategory] = useState("");
  const [location, setLocation] = useState("");
  const [minOrders, setMinOrders] = useState("");
  const [minSpend, setMinSpend] = useState("");
  const [inactiveDays, setInactiveDays] = useState("");
  const [lifecycleSegment, setLifecycleSegment] = useState("");
  const [saving, setSaving] = useState(false);

  // Segment Preview Drawer State
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [previewCustomers, setPreviewCustomers] = useState<any[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Edit Segment States
  const [editingSegmentId, setEditingSegmentId] = useState<string | null>(null);

  // AI Modify States
  const [showAiModifyModal, setShowAiModifyModal] = useState(false);
  const [aiModifySegmentId, setAiModifySegmentId] = useState<string | null>(null);
  const [aiModifyPrompt, setAiModifyPrompt] = useState("");
  const [aiModifyLoading, setAiModifyLoading] = useState(false);

  const handleOpenEdit = (seg: Segment) => {
    let parsedQuery: any = {};
    try {
      parsedQuery = JSON.parse(seg.query);
    } catch (_) {}

    setEditingSegmentId(seg.id);
    setName(seg.name);
    setDescription(seg.description || "");
    setPrefCategory(parsedQuery.preferredCategory || "");
    setLocation(parsedQuery.location || "");
    setMinOrders(parsedQuery.minOrders ? String(parsedQuery.minOrders) : "");
    setMinSpend(parsedQuery.minTotalSpend ? String(parsedQuery.minTotalSpend) : "");
    setInactiveDays(parsedQuery.inactiveDays ? String(parsedQuery.inactiveDays) : "");
    setLifecycleSegment(parsedQuery.segment || "");
    setShowManualModal(true);
  };

  const handleOpenAiModify = (seg: Segment) => {
    setAiModifySegmentId(seg.id);
    setAiModifyPrompt("");
    setShowAiModifyModal(true);
  };

  const handleAiModifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiModifySegmentId || !aiModifyPrompt.trim()) return;

    const seg = segments.find(s => s.id === aiModifySegmentId);
    if (!seg) return;

    setAiModifyLoading(true);
    try {
      const fullPrompt = `Here is the current segment name: "${seg.name}", description: "${seg.description}", and query config: ${seg.query}. Update this segment based on these instructions: ${aiModifyPrompt}. Output the new segment name, description, and rules query object in JSON.`;
      
      const response = await fetch("/api/ai/segment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: fullPrompt })
      });
      const data = await response.json();
      if (data.success && data.result) {
        const putResponse = await fetch("/api/segments", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: aiModifySegmentId,
            name: data.result.name,
            description: data.result.description,
            query: JSON.stringify(data.result.query)
          })
        });
        const putData = await putResponse.json();
        if (putData.success) {
          alert(`Successfully modified segment with AI!`);
          setShowAiModifyModal(false);
          onRefresh();
        } else {
          alert(putData.error || "Failed to update segment query");
        }
      } else {
        alert(data.error || "Failed to modify segment with AI");
      }
    } catch (err) {
      console.error(err);
      alert("Network error during AI segment modification");
    } finally {
      setAiModifyLoading(false);
    }
  };

  // Load segment preview details
  const handleSelectSegment = async (segmentId: string) => {
    setSelectedSegmentId(segmentId);
    setPreviewLoading(true);
    setPreviewCustomers([]);
    try {
      const response = await fetch(`/api/segments?id=${segmentId}`);
      const data = await response.json();
      if (data.success) {
        setPreviewCustomers(data.customers || []);
      } else {
        console.error("Failed to load segment preview:", data.error);
      }
    } catch (err) {
      console.error("Failed to fetch segment preview:", err);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Suggested Prompt Templates
  const cat1 = categories.length > 0 ? categories[0] : "Snacks";
  const cat2 = categories.length > 1 ? categories[1] : "Beverages";
  const city1 = cities.length > 0 ? cities[0] : "Nagpur";

  const suggestedPrompts = [
    "Find high-value customers who haven't purchased in 90 days",
    `Active ${cat1} lovers from ${cities.includes("Delhi") ? "Delhi" : (cities[2] || "Delhi")} with total spending over ₹3,000`,
    `${cat2} buyers from ${cities.includes("Bangalore") ? "Bangalore" : (cities[5] || "Bangalore")} who placed more than 2 orders`,
    `Dormant female customers from ${city1}`
  ];

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  };

  const handleAiGenerate = async (e?: React.FormEvent, customPrompt?: string) => {
    if (e) e.preventDefault();
    const promptToSend = customPrompt || aiPrompt;
    if (!promptToSend.trim()) return;

    setAiLoading(true);
    setAiResult(null);
    try {
      const response = await fetch("/api/ai/segment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptToSend })
      });
      const data = await response.json();
      if (data.success && data.result) {
        setAiResult(data.result);
      } else {
        alert(data.error || "Failed to generate segment with AI");
      }
    } catch (err) {
      console.error(err);
      alert("Network error occurred during AI segment generation");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestionClick = (prompt: string) => {
    setAiPrompt(prompt);
    handleAiGenerate(undefined, prompt);
  };

  const saveSegment = async (segName: string, segDesc: string, queryObj: any) => {
    setSaving(true);
    try {
      const url = editingSegmentId ? "/api/segments" : "/api/segments";
      const method = editingSegmentId ? "PUT" : "POST";
      const bodyPayload: any = {
        name: segName,
        description: segDesc,
        query: JSON.stringify(queryObj)
      };
      if (editingSegmentId) {
        bodyPayload.id = editingSegmentId;
      }

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload)
      });
      const data = await response.json();
      if (data.success) {
        onRefresh();
        setEditingSegmentId(null);
        if (segName === aiResult?.name) {
          setAiResult(null);
          setAiPrompt("");
        } else {
          setShowManualModal(false);
          setName("");
          setDescription("");
          setPrefCategory("");
          setLocation("");
          setMinOrders("");
          setMinSpend("");
          setInactiveDays("");
          setLifecycleSegment("");
        }
      } else {
        alert(data.error || "Failed to save segment");
      }
    } catch (err) {
      console.error(err);
      alert("Network error saving segment");
    } finally {
      setSaving(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const queryObj: any = {};
    if (prefCategory) queryObj.preferredCategory = prefCategory;
    if (location) queryObj.location = location;
    if (minOrders) queryObj.minOrders = parseInt(minOrders, 10);
    if (minSpend) queryObj.minTotalSpend = parseFloat(minSpend);
    if (inactiveDays) queryObj.inactiveDays = parseInt(inactiveDays, 10);
    if (lifecycleSegment) queryObj.segment = lifecycleSegment;

    saveSegment(name, description, queryObj);
  };

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { y: 15, opacity: 0 },
    show: { 
      y: 0, 
      opacity: 1,
      transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const }
    }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      style={{ display: "flex", flexDirection: "column", gap: "32px", fontFamily: "var(--font-sans)" }}
    >
      
      {/* 1. Page Header */}
      <motion.div variants={itemVariants} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <span style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--secondary)", letterSpacing: "0.08em", fontWeight: 600 }}>
            Audience Builder
          </span>
          <h2 style={{ fontSize: "2.4rem", fontWeight: 700, letterSpacing: "-0.03em", marginTop: "4px", background: "linear-gradient(to right, #ffffff, #a1a1aa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Conversational Cohorts
          </h2>
        </div>
      </motion.div>

      {/* 2. Conversational prompt bar */}
      <motion.div 
        variants={itemVariants}
        className="glass"
        style={{
          padding: "32px",
          background: "linear-gradient(180deg, rgba(16, 16, 35, 0.4) 0%, rgba(10, 10, 22, 0.4) 100%)",
          borderRadius: "12px"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
          <span style={{ color: "var(--secondary)", display: "flex", alignItems: "center" }}><Sparkles size={16} /></span>
          <h3 style={{ fontSize: "1.1rem", color: "white", fontWeight: 700 }}>AI Natural-Language Segmentation</h3>
        </div>
        <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
          Describe who you want to target in plain English. The AI parses your intent and translates it into direct database filters.
        </p>

        <form onSubmit={handleAiGenerate} style={{ display: "flex", gap: "12px", width: "100%", position: "relative" }}>
          <input 
            type="text" 
            placeholder="e.g. Find high-value customers who haven't purchased in 90 days..." 
            style={{
              flex: 1,
              background: "rgba(255, 255, 255, 0.025)",
              border: "1px solid var(--border-light)",
              borderRadius: "8px",
              color: "white",
              padding: "0 18px",
              fontSize: "0.95rem",
              height: "48px",
              outline: "none",
              transition: "border-color 0.2s ease"
            }}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            disabled={aiLoading}
          />
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="submit" 
            className={styles.btnAi}
            style={{ padding: "0 24px", height: "48px", borderRadius: "8px", fontSize: "0.9rem", fontWeight: 600, cursor: "pointer" }}
            disabled={aiLoading}
          >
            {aiLoading ? "Thinking..." : "Compile Rules"}
          </motion.button>
        </form>

        {/* Suggested Prompts Grid */}
        <div style={{ marginTop: "20px" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", display: "block", marginBottom: "8px", fontWeight: 600 }}>
            Quick Templates
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {suggestedPrompts.map((prompt) => (
              <button
                key={prompt}
                onClick={() => handleSuggestionClick(prompt)}
                className="glass-hover"
                style={{
                  fontSize: "0.75rem",
                  padding: "6px 12px",
                  borderRadius: "20px",
                  background: "rgba(255, 255, 255, 0.02)",
                  border: "1px solid var(--border-light)",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  textAlign: "left"
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* AI Result Parser Display */}
        <AnimatePresence>
          {aiResult && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              style={{ overflow: "hidden", marginTop: "24px" }}
            >
              <div 
                className="glass" 
                style={{ 
                  padding: "24px", 
                  background: "rgba(255,255,255,0.01)", 
                  borderLeft: "3px solid var(--secondary)",
                  borderRadius: "8px"
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                  <div>
                    <h4 style={{ color: "white", fontSize: "1.1rem", fontWeight: 700 }}>{aiResult.name}</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "4px" }}>{aiResult.description}</p>
                  </div>
                  <motion.button 
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => saveSegment(aiResult.name, aiResult.description, aiResult.query)}
                    className={styles.btnPrimary}
                    style={{ padding: "8px 16px", borderRadius: "6px", fontSize: "0.8rem", cursor: "pointer" }}
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Save AI Segment"}
                  </motion.button>
                </div>

                {/* Rules Visual Preview */}
                <div style={{ marginBottom: "16px" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>Extracted Rule Parameters:</span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px" }}>
                    {Object.entries(aiResult.query).map(([key, value]) => (
                      <span 
                        key={key} 
                        style={{ 
                          fontSize: "0.75rem", 
                          padding: "4px 10px", 
                          borderRadius: "4px", 
                          background: "rgba(6,182,212,0.08)", 
                          color: "var(--secondary)",
                          border: "1px solid rgba(6,182,212,0.2)"
                        }}
                      >
                        <strong>{key}:</strong> {String(value)}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Code Previews */}
                <div style={{ display: "flex", gap: "16px", borderBottom: "1px solid var(--border-light)", marginBottom: "12px" }}>
                  <button
                    type="button"
                    onClick={() => setActivePreviewTab("sqlite")}
                    style={{
                      background: "none",
                      border: "none",
                      borderBottom: activePreviewTab === "sqlite" ? "2px solid var(--primary-hover)" : "2px solid transparent",
                      color: activePreviewTab === "sqlite" ? "white" : "var(--text-dimmed)",
                      cursor: "pointer",
                      padding: "8px 12px 10px 12px",
                      fontSize: "0.8rem",
                      fontWeight: 600
                    }}
                  >
                    SQLite / Prisma Query
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePreviewTab("mongodb")}
                    style={{
                      background: "none",
                      border: "none",
                      borderBottom: activePreviewTab === "mongodb" ? "2px solid var(--secondary)" : "2px solid transparent",
                      color: activePreviewTab === "mongodb" ? "white" : "var(--text-dimmed)",
                      cursor: "pointer",
                      padding: "8px 12px 10px 12px",
                      fontSize: "0.8rem",
                      fontWeight: 600
                    }}
                  >
                    MongoDB Pipeline
                  </button>
                </div>

                {activePreviewTab === "sqlite" ? (
                  <div>
                    <pre className={styles.jsonCode} style={{ margin: 0, padding: "14px", background: "rgba(0,0,0,0.25)" }}>
                      {JSON.stringify(aiResult.query, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)" }}>Dynamic MongoDB JSON query:</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(aiResult.mongoPipeline || "");
                          alert("Copied MongoDB Pipeline to Clipboard!");
                        }}
                        className={styles.btnSecondary}
                        style={{ padding: "4px 8px", fontSize: "0.7rem", height: "24px" }}
                      >
                        Copy Pipeline
                      </button>
                    </div>
                    <pre className={styles.jsonCode} style={{ margin: 0, padding: "14px", background: "rgba(0,0,0,0.25)", color: "#22d3ee" }}>
                      {aiResult.mongoPipeline || "No MongoDB Pipeline generated."}
                    </pre>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 3. Directory Title & Actions */}
      <motion.div 
        variants={itemVariants} 
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-light)", paddingBottom: "12px", marginTop: "12px" }}
      >
        <h3 style={{ color: "white", fontSize: "1.1rem", fontWeight: 700 }}>Saved Customer Audiences</h3>
        <button 
          onClick={() => setShowManualModal(true)} 
          className={styles.btnSecondary}
          style={{ padding: "8px 14px", borderRadius: "6px", fontSize: "0.8rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}
        >
          <Plus size={14} /> Create Manually
        </button>
      </motion.div>

      {/* 4. Audiences Cards Grid */}
      <motion.div 
        variants={containerVariants} 
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "24px" }}
      >
        {segments.length > 0 ? (
          segments.map((seg) => {
            let parsedQuery = {};
            try {
              parsedQuery = JSON.parse(seg.query);
            } catch (_) {}

            return (
              <motion.div 
                key={seg.id}
                variants={itemVariants}
                className="glass"
                whileHover={{ y: -4, borderColor: "rgba(255, 255, 255, 0.15)", backgroundColor: "rgba(14, 35, 41, 0.45)" }}
                onClick={() => handleSelectSegment(seg.id)}
                style={{ 
                  padding: "24px", 
                  display: "flex", 
                  flexDirection: "column", 
                  justifyContent: "space-between",
                  backgroundColor: "rgba(9, 23, 27, 0.25)",
                  borderRadius: "10px",
                  transition: "all 0.25s ease",
                  minHeight: "240px",
                  cursor: "pointer"
                }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                    <h4 style={{ color: "white", fontSize: "1.05rem", fontWeight: 700 }}>{seg.name}</h4>
                    <span 
                      style={{ 
                        fontSize: "0.75rem",
                        padding: "3px 8px",
                        borderRadius: "12px",
                        background: "rgba(6, 182, 212, 0.08)", 
                        color: "#22d3ee", 
                        border: "1px solid rgba(6,182,212,0.15)",
                        fontWeight: 600
                      }}
                    >
                      {seg.audienceSize} shoppers
                    </span>
                  </div>
                  <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", marginBottom: "16px", lineHeight: 1.45 }}>
                    {seg.description || "No description provided."}
                  </p>
                </div>
                
                <div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "14px" }}>
                    {Object.entries(parsedQuery).map(([k, v]) => {
                      let displayVal = "";
                      if (k === "customerIdList" && Array.isArray(v)) {
                        displayVal = `${v.length} Customers`;
                      } else if (Array.isArray(v)) {
                        const joined = v.join(", ");
                        displayVal = joined.length > 25 ? joined.slice(0, 25) + "..." : joined;
                      } else {
                        const strVal = String(v);
                        displayVal = strVal.length > 25 ? strVal.slice(0, 25) + "..." : strVal;
                      }
                      return (
                        <span 
                          key={k} 
                          style={{ 
                            fontSize: "0.7rem", 
                            padding: "2px 6px", 
                            background: "rgba(255,255,255,0.03)", 
                            border: "1px solid var(--border-light)", 
                            color: "var(--text-dimmed)", 
                            borderRadius: "4px",
                            wordBreak: "break-all",
                            whiteSpace: "normal",
                            maxWidth: "100%"
                          }}
                        >
                          <strong>{k}:</strong> {displayVal}
                        </span>
                      );
                    })}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.7rem", color: "var(--text-dimmed)", borderTop: "1px solid var(--border-light)", paddingTop: "10px" }}>
                    <span>Rules Schema</span>
                    <span>Created: {formatDate(seg.createdAt)}</span>
                  </div>

                  <div style={{ display: "flex", gap: "8px", marginTop: "12px", borderTop: "1px solid rgba(255,255,255,0.05)", paddingTop: "12px" }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit(seg);
                      }}
                      className={styles.btnSecondary}
                      style={{ flex: 1, padding: "6px 8px", fontSize: "0.7rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px", height: "30px" }}
                    >
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                      Edit
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenAiModify(seg);
                      }}
                      className={styles.btnAi}
                      style={{ flex: 1, padding: "6px 8px", fontSize: "0.7rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "4px", height: "30px" }}
                    >
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
                      Modify with AI
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })
        ) : (
          <div className="glass" style={{ gridColumn: "1/-1", textAlign: "center", padding: "64px", color: "var(--text-dimmed)" }}>
            No saved audiences. Enter a prompt in the AI Segment Builder above to segment your database!
          </div>
        )}
      </motion.div>

      {/* Manual Builder Modal */}
      {showManualModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle} style={{ color: "white", fontWeight: 700 }}>
                {editingSegmentId ? "Edit Segment Rules" : "Manual Audience Segments"}
              </h3>
              <button 
                onClick={() => { 
                  setShowManualModal(false); 
                  setEditingSegmentId(null);
                  setName("");
                  setDescription("");
                  setPrefCategory("");
                  setLocation("");
                  setMinOrders("");
                  setMinSpend("");
                  setInactiveDays("");
                  setLifecycleSegment("");
                }} 
                className={styles.drawerClose}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleManualSubmit}>
              <div className={styles.modalBody} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Segment Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Bangalore Coffee Fanatics" 
                    className={styles.formInput}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Description</label>
                  <textarea 
                    placeholder="Describe target shoppers segment..." 
                    className={styles.formTextarea}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Lifecycle Segment</label>
                  <select 
                    className={styles.formSelect} 
                    value={lifecycleSegment} 
                    onChange={(e) => setLifecycleSegment(e.target.value)}
                  >
                    <option value="">Any</option>
                    <option value="Champion">Champion</option>
                    <option value="VIP Customer">VIP Customer</option>
                    <option value="Loyal Customer">Loyal Customer</option>
                    <option value="At Risk">At Risk</option>
                    <option value="Dormant">Dormant</option>
                    <option value="New Customer">New Customer</option>
                  </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Preferred Category</label>
                    <select className={styles.formSelect} value={prefCategory} onChange={(e) => setPrefCategory(e.target.value)}>
                      <option value="">Any</option>
                      {categories.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Location (City)</label>
                    <select className={styles.formSelect} value={location} onChange={(e) => setLocation(e.target.value)}>
                      <option value="">Any</option>
                      {cities.map(city => (
                        <option key={city} value={city}>{city}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Min Completed Orders</label>
                    <input 
                      type="number" 
                      placeholder="0" 
                      className={styles.formInput}
                      value={minOrders}
                      onChange={(e) => setMinOrders(e.target.value)}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label className={styles.formLabel}>Min Spend (INR)</label>
                    <input 
                      type="number" 
                      placeholder="0.00" 
                      className={styles.formInput}
                      value={minSpend}
                      onChange={(e) => setMinSpend(e.target.value)}
                    />
                  </div>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Haven't purchased in (days)</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 45" 
                    className={styles.formInput}
                    value={inactiveDays}
                    onChange={(e) => setInactiveDays(e.target.value)}
                  />
                </div>

              </div>
              <div className={styles.modalFooter}>
                <button 
                  type="button" 
                  onClick={() => { 
                    setShowManualModal(false); 
                    setEditingSegmentId(null);
                    setName("");
                    setDescription("");
                    setPrefCategory("");
                    setLocation("");
                    setMinOrders("");
                    setMinSpend("");
                    setInactiveDays("");
                    setLifecycleSegment("");
                  }} 
                  className={styles.btnSecondary}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={saving}>
                  {saving ? "Saving..." : "Save Audience"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Modify Modal */}
      {showAiModifyModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle} style={{ color: "white", fontWeight: 700 }}>AI Segment Modifier</h3>
              <button onClick={() => setShowAiModifyModal(false)} className={styles.drawerClose}>×</button>
            </div>
            <form onSubmit={handleAiModifySubmit}>
              <div className={styles.modalBody} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label className={styles.formLabel} style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>Current Segment</label>
                  <p style={{ fontSize: "1rem", color: "white", fontWeight: 600 }}>
                    {segments.find(s => s.id === aiModifySegmentId)?.name}
                  </p>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px", wordBreak: "break-all" }}>
                    Config: {segments.find(s => s.id === aiModifySegmentId)?.query}
                  </p>
                </div>
                
                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>What would you like to modify?</label>
                  <textarea 
                    placeholder="e.g. change preferred category to Apparel, set location to Mumbai and min spending to 3000..." 
                    className={styles.formTextarea}
                    value={aiModifyPrompt}
                    onChange={(e) => setAiModifyPrompt(e.target.value)}
                    required
                    style={{ height: "100px", resize: "none" }}
                  />
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" onClick={() => setShowAiModifyModal(false)} className={styles.btnSecondary}>Cancel</button>
                <button type="submit" className={styles.btnAi} disabled={aiModifyLoading}>
                  {aiModifyLoading ? "AI Modifying..." : "Modify with AI"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Segment Preview Drawer */}
      <AnimatePresence>
        {selectedSegmentId && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className={styles.drawerOverlay} 
              onClick={() => setSelectedSegmentId(null)}
              style={{ position: "fixed", zIndex: 100, top: 0, left: 0, right: 0, bottom: 0 }}
            />
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className={styles.drawer}
              style={{ position: "fixed", zIndex: 101, top: 0, right: 0, height: "100%", width: "500px" }}
            >
              <div className={styles.drawerHeader}>
                <div>
                  <h3 style={{ color: "white", fontSize: "1.25rem", fontWeight: 700 }}>
                    {segments.find(s => s.id === selectedSegmentId)?.name}
                  </h3>
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {segments.find(s => s.id === selectedSegmentId)?.audienceSize} matching shoppers
                  </p>
                </div>
                <button 
                  onClick={() => setSelectedSegmentId(null)} 
                  className={styles.drawerClose}
                  style={{ border: "none", background: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: "1.8rem" }}
                >
                  &times;
                </button>
              </div>

              <div className={styles.drawerBody} style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
                {previewLoading ? (
                  <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "16px", padding: "40px" }}>
                    <div className={styles.shimmerBg} style={{ width: "48px", height: "48px", borderRadius: "50%" }}></div>
                    <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>Evaluating segment audience...</p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "16px", height: "100%" }}>
                    <div className={styles.drawerSectionTitle} style={{ margin: 0, paddingBottom: "8px" }}>Matching Customers</div>
                    {previewCustomers.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "12px", overflowY: "auto", maxHeight: "calc(100vh - 180px)", paddingBottom: "24px" }}>
                        {previewCustomers.map((cust) => (
                          <div 
                            key={cust.customerId} 
                            className="glass" 
                            style={{ 
                              padding: "14px", 
                              background: "rgba(255, 255, 255, 0.015)", 
                              borderRadius: "8px",
                              border: "1px solid var(--border-light)",
                              display: "flex",
                              flexDirection: "column",
                              gap: "6px"
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                              <span style={{ fontWeight: 600, color: "white", fontSize: "0.9rem" }}>{cust.name}</span>
                              <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)" }}>ID: {cust.customerId}</span>
                            </div>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "0.75rem", color: "var(--text-muted)", alignItems: "center" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}><Mail size={12} /> {cust.email}</div>
                              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}><Phone size={12} /> {cust.phone}</div>
                              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}><MapPin size={12} /> {cust.city} ({cust.gender})</div>
                              <div style={{ display: "flex", alignItems: "center", gap: "4px" }}><ShoppingBag size={12} /> {cust.preferredCategory || "None"}</div>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid rgba(255,255,255,0.04)", paddingTop: "6px", marginTop: "2px", fontSize: "0.75rem" }}>
                              <span style={{ color: "var(--primary-hover)", fontWeight: 500 }}>
                                Spend: ₹{cust.totalSpend.toLocaleString("en-IN")} ({cust.totalOrders} orders)
                              </span>
                              <span style={{ color: "var(--text-dimmed)", fontSize: "0.7rem" }}>
                                Last order: {cust.lastPurchaseDate ? formatDate(cust.lastPurchaseDate) : "Never"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ color: "var(--text-dimmed)", textAlign: "center", padding: "40px 0" }}>
                        No customers currently match this segment's query.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </motion.div>
  );
}
