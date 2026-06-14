import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "../app/page.module.css";
import { Sparkles, Target, Mail, MessageSquare, Smartphone, MessageCircle, Send } from "lucide-react";

interface Segment {
  id: string;
  name: string;
  audienceSize: number;
}

interface CommLog {
  id: string;
  recipient: string;
  channel: string;
  message: string;
  status: string;
  errorDetail?: string | null;
  updatedAt: string;
  customer: {
    name: string;
  };
}

interface Campaign {
  id: string;
  ids?: string[];
  name: string;
  channel: string;
  messageTemplate: string;
  status: string;
  sentCount: number;
  deliveredCount: number;
  openedCount: number;
  clickedCount: number;
  conversionCount: number;
  revenue: number;
  createdAt: string;
  segment: Segment;
  communications?: CommLog[];
}

interface CampaignsProps {
  campaigns: Campaign[];
  segments: Segment[];
  onRefresh: () => void;
  autofillData?: {
    name?: string;
    channel?: string;
    segmentId?: string;
    template?: string;
  } | null;
  onClearAutofill?: () => void;
}

export default function Campaigns({ campaigns, segments, onRefresh, autofillData, onClearAutofill }: CampaignsProps) {
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createStep, setCreateStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Form State
  const [cName, setCName] = useState("");
  const [cSegment, setCSegment] = useState("");
  const [cChannel, setCChannel] = useState("whatsapp");
  const [cTemplate, setCTemplate] = useState("");
  const [saving, setSaving] = useState(false);
  const [strategistData, setStrategistData] = useState<any>(null);
  const [strategistLoading, setStrategistLoading] = useState(false);
  const [showManualChannelSelector, setShowManualChannelSelector] = useState(false);

  // AI copywriting states
  const [aiGoal, setAiGoal] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDrafts, setAiDrafts] = useState<string[]>([]);

  // Detailed view Drawer
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [detailedCampaign, setDetailedCampaign] = useState<Campaign | null>(null);
  const [sendingCampaignId, setSendingCampaignId] = useState<string | null>(null);

  // Trigger autofill if AI Copilot requests it
  useEffect(() => {
    if (autofillData) {
      setCName(autofillData.name || "");
      setCChannel(autofillData.channel || "whatsapp");
      setCSegment(autofillData.segmentId || "");
      setCTemplate(autofillData.template || "");
      setCreateStep(5); // Jump straight to finalize step
      setShowCreateModal(true);
      if (onClearAutofill) onClearAutofill();
    }
  }, [autofillData]);
  
  // Trigger AI Strategist audit when entering Step 4 (Channel Selection)
  useEffect(() => {
    if (createStep === 4 && cSegment) {
      setStrategistLoading(true);
      setStrategistData(null);
      setShowManualChannelSelector(false);
      fetch("/api/ai/strategist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segmentId: cSegment, goal: aiGoal })
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.success) {
            setStrategistData(data);
            if (data.recommendedChannel) {
              setCChannel(data.recommendedChannel);
            }
          }
        })
        .catch((err) => console.error("Failed to run strategist audit:", err))
        .finally(() => setStrategistLoading(false));
    }
  }, [createStep, cSegment, aiGoal]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  };

  const fetchCampaignDetails = async (id: string) => {
    try {
      const response = await fetch(`/api/campaigns/${id}`);
      const data = await response.json();
      if (data.success && data.campaign) {
        setDetailedCampaign(data.campaign);
      }
    } catch (err) {
      console.error("Failed to fetch campaign details:", err);
    }
  };

  useEffect(() => {
    if (!selectedCampaignId) {
      setDetailedCampaign(null);
      return;
    }

    // Find the campaign from local state to display metrics instantly
    const localCamp = campaigns.find(c => c.id === selectedCampaignId || c.ids?.includes(selectedCampaignId));
    if (localCamp) {
      setDetailedCampaign(prev => ({
        ...localCamp,
        // Preserve any existing communications if we are refreshing the same campaign
        communications: prev?.id === selectedCampaignId ? prev.communications : undefined
      }));
    }

    fetchCampaignDetails(selectedCampaignId);

    const interval = setInterval(() => {
      fetchCampaignDetails(selectedCampaignId);
      onRefresh();
    }, 2000);

    return () => clearInterval(interval);
  }, [selectedCampaignId, campaigns]);

  // Generate Copy with AI
  const handleAiCopywrite = async () => {
    if (!aiGoal.trim()) return;
    setAiLoading(true);
    setAiDrafts([]);
    try {
      const response = await fetch("/api/ai/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiGoal, channel: cChannel })
      });
      const data = await response.json();
      if (data.success && data.drafts) {
        setAiDrafts(data.drafts);
        setCreateStep(2); // Advance to AI Recommendations Step
      } else {
        alert(data.error || "Failed to generate AI drafts.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error copying template drafts");
    } finally {
      setAiLoading(false);
    }
  };

  // Launch Campaign Send
  const handleSendCampaign = async (id: string) => {
    if (sendingCampaignId) return;
    setSendingCampaignId(id);
    try {
      const response = await fetch("/api/campaigns/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: id })
      });
      const data = await response.json();
      if (data.success) {
        onRefresh();
        setSelectedCampaignId(id); // open detailed drawer
      } else {
        alert(data.error || "Failed to initiate sending");
      }
    } catch (err) {
      console.error(err);
      alert("Network error initiating dispatches");
    } finally {
      setSendingCampaignId(null);
    }
  };

  // Handle Create Campaign Submit
  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cSegment || !cTemplate.trim()) {
      alert("Please complete the AI strategist steps before launching.");
      return;
    }

    setSaving(true);
    try {
      if (!showManualChannelSelector) {
        // Deploy as a Multi-Channel Journey
        const secondaryChannel = strategistData?.recommendedChannel || "whatsapp";
        const tertiaryChannel = secondaryChannel === "whatsapp" ? "sms" : "whatsapp";

        const journeySteps = [
          {
            id: `msg_step_1_${Date.now()}`,
            type: "message",
            channel: "email",
            messageTemplate: `Welcome Offer: ${cTemplate}`
          },
          {
            id: `delay_step_1_${Date.now()}`,
            type: "delay",
            durationSeconds: 5
          },
          {
            id: `msg_step_2_${Date.now()}`,
            type: "message",
            channel: secondaryChannel,
            messageTemplate: cTemplate
          },
          {
            id: `delay_step_2_${Date.now()}`,
            type: "delay",
            durationSeconds: 5
          },
          {
            id: `msg_step_3_${Date.now()}`,
            type: "message",
            channel: tertiaryChannel,
            messageTemplate: `Scarcity Scarcity: ${cTemplate}`
          }
        ];

        // 1. Create Journey Draft
        const journeyResponse = await fetch("/api/journeys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cName,
            trigger: "manual",
            steps: JSON.stringify(journeySteps)
          })
        });
        const journeyData = await journeyResponse.json();
        if (!journeyData.success) {
          throw new Error(journeyData.error || "Failed to create AI recommended journey draft");
        }

        // 2. Activate Journey and Enroll Segment shoppers
        const activateResponse = await fetch("/api/journeys", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            journeyId: journeyData.journey.id,
            segmentId: cSegment
          })
        });
        const activateData = await activateResponse.json();
        if (!activateData.success) {
          throw new Error(activateData.error || "Failed to deploy and activate journey");
        }

        onRefresh();
        setShowCreateModal(false);
      } else {
        // Deploy as standard single-channel Campaign
        const response = await fetch("/api/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cName,
            segmentId: cSegment,
            channel: cChannel,
            messageTemplate: cTemplate
          })
        });
        const data = await response.json();
        if (!data.success) {
          throw new Error(data.error || "Failed to create campaign");
        }

        onRefresh();
        setShowCreateModal(false);
      }

      // Reset state
      setCName("");
      setCSegment("");
      setCChannel("whatsapp");
      setCTemplate("");
      setAiGoal("");
      setAiDrafts([]);
      setCreateStep(1);
    } catch (err: any) {
      console.error(err);
      alert(err.message || "Failed to deploy strategy");
    } finally {
      setSaving(false);
    }
  };

  const selectDraftAndAdvance = (draftText: string) => {
    setCTemplate(draftText);
    // Autofill campaign name if empty
    if (!cName) {
      const dateStr = new Date().toLocaleDateString("en-IN", { month: "short", day: "numeric" });
      setCName(`AI Campaign: ${aiGoal.slice(0, 15)} (${dateStr})`);
    }
    setCreateStep(3); // Advance to Audience selection
  };

  const getChannelBadge = (ch: string) => {
    const map: Record<string, string> = {
      whatsapp: styles.badgeWhatsapp,
      sms: styles.badgeSms,
      email: styles.badgeEmail,
      rcs: styles.badgeRcs
    };
    return map[ch.toLowerCase()] || styles.badgeDraft;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", fontFamily: "var(--font-sans)" }}>
      
      {/* 1. Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: "8px" }}>
        <div>
          <span style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--secondary)", letterSpacing: "0.08em", fontWeight: 600 }}>
            Outbound Marketing
          </span>
          <h2 style={{ fontSize: "2.4rem", fontWeight: 700, letterSpacing: "-0.03em", marginTop: "4px", background: "linear-gradient(to right, #ffffff, #a1a1aa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Campaign Streams
          </h2>
        </div>
        <motion.button 
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => { setCreateStep(1); setShowCreateModal(true); }}
          className={styles.btnPrimary}
          style={{ padding: "12px 20px", borderRadius: "8px", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}
        >
          <Sparkles size={16} /> AI Campaign Strategist
        </motion.button>
      </div>

      {/* 2. Rich Row Card List instead of HTML Tables */}
      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {campaigns.length > 0 ? (
          campaigns.map((c) => {
            const hasSent = c.sentCount > 0;
            const ctr = c.deliveredCount > 0 ? ((c.clickedCount / c.deliveredCount) * 100).toFixed(1) : "0.0";
            const deliveryRate = c.sentCount > 0 ? ((c.deliveredCount / c.sentCount) * 100).toFixed(0) : "0";

            return (
              <motion.div 
                key={c.id}
                className="glass"
                whileHover={c.status !== "draft" ? { y: -3, borderColor: "rgba(255, 255, 255, 0.15)", backgroundColor: "rgba(10, 10, 26, 0.45)" } : { y: -1 }}
                onClick={() => {
                  if (c.status !== "draft") setSelectedCampaignId(c.id);
                }}
                style={{
                  padding: "24px",
                  backgroundColor: "rgba(10, 10, 22, 0.35)",
                  borderRadius: "12px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "18px",
                  transition: "all 0.25s ease",
                  cursor: c.status !== "draft" ? "pointer" : "default"
                }}
              >
                {/* Upper row: Details & Status */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <h4 style={{ color: "#fff", fontSize: "1.2rem", fontWeight: 700, letterSpacing: "-0.02em" }}>{c.name}</h4>
                      <span className={`${styles.badge} ${getChannelBadge(c.channel)}`}>
                        {c.channel.toUpperCase()}
                      </span>
                    </div>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)", marginTop: "4px" }}>
                      Target: <strong>{c.segment?.name}</strong> • Created: {formatDate(c.createdAt)}
                    </p>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span className={`${styles.badge} ${c.status === "sending" ? styles.badgeSending : c.status === "completed" ? styles.badgeCompleted : styles.badgeDraft}`}>
                      {c.status.toUpperCase()}
                    </span>

                    {c.status === "draft" ? (
                      <motion.button 
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={(e) => { e.stopPropagation(); handleSendCampaign(c.id); }}
                        className={styles.btnPrimary}
                        style={{ padding: "6px 12px", fontSize: "0.75rem", borderRadius: "6px", cursor: "pointer" }}
                        disabled={sendingCampaignId === c.id}
                      >
                        {sendingCampaignId === c.id ? "Sending..." : "⚡ Dispatch Campaign"}
                      </motion.button>
                    ) : (
                      <button 
                        onClick={(e) => { e.stopPropagation(); setSelectedCampaignId(c.id); }}
                        className={styles.btnSecondary}
                        style={{ padding: "6px 12px", fontSize: "0.75rem", borderRadius: "6px", cursor: "pointer" }}
                      >
                        Performance Drawer
                      </button>
                    )}
                  </div>
                </div>

                {/* Lower Row: Analytics and Progress Bar */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "16px", borderTop: "1px solid var(--border-light)", paddingTop: "16px" }}>
                  
                  {/* Delivery Bar */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
                      <span>Delivery Rate</span>
                      <span style={{ fontWeight: 600, color: "white" }}>{deliveryRate}%</span>
                    </div>
                    <div style={{ width: "100%", height: "4px", background: "rgba(255,255,255,0.03)", borderRadius: "2px", overflow: "hidden" }}>
                      <div style={{ width: `${deliveryRate}%`, height: "100%", background: "var(--secondary)" }} />
                    </div>
                  </div>

                  {/* Attributed Clicks */}
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dimmed)" }}>Clicks / Open Rate</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "white", marginTop: "2px" }}>
                      {c.clickedCount} <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>({ctr}% CTR)</span>
                    </div>
                  </div>

                  {/* Conversions */}
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dimmed)" }}>Conversions (Purchases)</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "white", marginTop: "2px" }}>
                      {c.conversionCount} <span style={{ fontSize: "0.75rem", color: "var(--success)" }}>({c.sentCount > 0 ? ((c.conversionCount / c.sentCount) * 100).toFixed(1) : "0"}%)</span>
                    </div>
                  </div>

                  {/* Revenue indicator */}
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-dimmed)" }}>Attributed Revenue</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--success)", marginTop: "2px" }}>
                      +{formatCurrency(c.revenue)}
                    </div>
                  </div>

                </div>
              </motion.div>
            );
          })
        ) : (
          <div className="glass" style={{ textAlign: "center", padding: "64px", color: "var(--text-dimmed)" }}>
            No outbound campaigns configured yet. Launch the AI Campaign Strategist to generate one.
          </div>
        )}
      </div>

      {/* 3. Campaign Details Side Drawer */}
      {selectedCampaignId && (
        <>
          <div className={styles.drawerOverlay} onClick={() => setSelectedCampaignId(null)} />
          <div className={styles.drawer} style={{ width: "550px" }}>
            <div className={styles.drawerHeader}>
              <div>
                <h3 style={{ fontSize: "1.25rem", color: "white", fontWeight: 700 }}>
                  {detailedCampaign ? detailedCampaign.name : "Loading..."}
                </h3>
                {detailedCampaign && (
                  <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>
                    Target Audience: {detailedCampaign.segment?.name} ({detailedCampaign.channel.toUpperCase()})
                  </p>
                )}
              </div>
              <button className={styles.drawerClose} onClick={() => setSelectedCampaignId(null)}>×</button>
            </div>

            {detailedCampaign ? (
              <div className={styles.drawerBody}>
                {/* performance cards */}
                <div>
                  <div className={styles.drawerSectionTitle}>Performance Metrics</div>
                  <div style={{ background: "rgba(0,0,0,0.15)", padding: "20px", borderRadius: "8px", border: "1px solid var(--border-light)" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "12px", textAlign: "center", marginBottom: "16px" }}>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Sent / Delivered</div>
                        <div style={{ fontWeight: 700, color: "white", fontSize: "1.1rem" }}>
                          {detailedCampaign.sentCount} / {detailedCampaign.deliveredCount}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>CTR</div>
                        <div style={{ fontWeight: 700, color: "var(--secondary)", fontSize: "1.1rem" }}>
                          {detailedCampaign.deliveredCount > 0 
                            ? ((detailedCampaign.clickedCount / detailedCampaign.deliveredCount) * 100).toFixed(1) + "%" 
                            : "0.0%"}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>Campaign Revenue</div>
                        <div style={{ fontWeight: 700, color: "var(--success)", fontSize: "1.1rem" }}>
                          {formatCurrency(detailedCampaign.revenue)}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "var(--text-dimmed)", borderTop: "1px solid var(--border-light)", paddingTop: "12px" }}>
                      <span>Opens: {detailedCampaign.openedCount}</span>
                      <span>Clicks: {detailedCampaign.clickedCount}</span>
                      <span>Purchases: {detailedCampaign.conversionCount}</span>
                    </div>
                  </div>
                </div>

                {/* message text */}
                <div>
                  <div className={styles.drawerSectionTitle}>Personalized Template Message</div>
                  <p style={{ 
                    background: "rgba(255,255,255,0.01)", 
                    padding: "16px", 
                    borderRadius: "8px", 
                    border: "1px solid var(--border-light)", 
                    fontSize: "0.85rem",
                    color: "#e2e8f0",
                    lineHeight: 1.5 
                  }}>
                    "{detailedCampaign.messageTemplate}"
                  </p>
                </div>

                {/* delivery list logs */}
                <div>
                  <div className={styles.drawerSectionTitle}>
                    Delivery Event Stream {detailedCampaign.status === "sending" && "⏳"}
                  </div>
                  <div className={styles.historyList}>
                    {detailedCampaign.communications === undefined ? (
                      <div className="shimmer-bg" style={{ height: "64px", border: "1px solid rgba(255,255,255,0.03)", display: "flex", alignItems: "center", paddingLeft: "16px", borderRadius: "8px" }}>
                        <span style={{ color: "var(--text-dimmed)", fontSize: "0.75rem" }}>Loading event stream...</span>
                      </div>
                    ) : detailedCampaign.communications && detailedCampaign.communications.length > 0 ? (
                      detailedCampaign.communications.map((comm) => (
                        <div 
                          key={comm.id} 
                          className={styles.historyItem} 
                          style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px", padding: "14px" }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
                            <span style={{ fontWeight: 600, color: "white" }}>
                              {comm.customer?.name}
                            </span>
                            <span 
                              className={styles.badge}
                              style={{
                                background: comm.status === "converted" ? "rgba(16, 185, 129, 0.15)" :
                                             comm.status === "clicked" ? "rgba(6, 182, 212, 0.15)" :
                                             comm.status === "opened" ? "rgba(139, 92, 246, 0.15)" :
                                             comm.status === "failed" ? "rgba(239, 68, 68, 0.15)" :
                                             comm.status === "delivered" ? "rgba(16, 185, 129, 0.08)" : "rgba(107, 114, 128, 0.15)",
                                color: comm.status === "converted" ? "#10b981" :
                                       comm.status === "clicked" ? "#06b6d4" :
                                       comm.status === "opened" ? "#a78bfa" :
                                       comm.status === "failed" ? "#ef4444" :
                                       comm.status === "delivered" ? "#10b981" : "#9ca3af"
                              }}
                            >
                              {comm.status.toUpperCase()}
                            </span>
                          </div>

                          <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", width: "100%" }}>
                            "{comm.message}"
                          </p>

                          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", fontSize: "0.7rem", color: "var(--text-dimmed)" }}>
                            <span>Recipient: {comm.recipient}</span>
                            {comm.errorDetail && <span style={{ color: "var(--danger)" }}>{comm.errorDetail}</span>}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: "0.85rem", color: "var(--text-dimmed)", padding: "12px 0" }}>
                        No delivery logs yet. Click send to initiate.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ padding: "48px", textAlign: "center", color: "var(--text-dimmed)" }}>
                Loading campaign performance metrics...
              </div>
            )}
          </div>
        </>
      )}

      {/* 4. AI Strategist Campaign Creation Wizard Modal */}
      {showCreateModal && (
        <div className={styles.modalOverlay}>
          <div className={styles.modal} style={{ width: "650px", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <div className={styles.modalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span><Sparkles size={16} style={{ color: "var(--secondary)" }} /></span>
                <h3 className={styles.modalTitle} style={{ color: "white", fontWeight: 700 }}>AI Campaign Strategist Wizard</h3>
              </div>
              <button className={styles.drawerClose} onClick={() => setShowCreateModal(false)}>×</button>
            </div>

            <form onSubmit={handleCreateCampaign} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
              <div className={styles.modalBody} style={{ padding: "28px", overflowY: "auto", flex: 1 }}>
                
                {/* Horizontal Progress Steps */}
                <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid var(--border-light)", paddingBottom: "16px", marginBottom: "24px" }}>
                  {[
                    { s: 1, label: "Goal" },
                    { s: 2, label: "AI Recommendations" },
                    { s: 3, label: "Audience" },
                    { s: 4, label: "Channel" },
                    { s: 5, label: "Finalize" }
                  ].map((stepObj) => (
                    <div 
                      key={stepObj.s}
                      style={{ 
                        fontSize: "0.75rem", 
                        fontWeight: 600, 
                        color: createStep === stepObj.s ? "var(--secondary)" : createStep > stepObj.s ? "white" : "var(--text-dimmed)",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px"
                      }}
                    >
                      <span style={{ 
                        width: "18px", 
                        height: "18px", 
                        borderRadius: "50%", 
                        background: createStep === stepObj.s ? "var(--secondary-glow)" : createStep > stepObj.s ? "var(--success)" : "rgba(255,255,255,0.03)",
                        border: "1px solid var(--border-light)",
                        color: createStep >= stepObj.s ? "#fff" : "var(--text-dimmed)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.65rem"
                      }}>
                        {createStep > stepObj.s ? "✓" : stepObj.s}
                      </span>
                      <span>{stepObj.label}</span>
                    </div>
                  ))}
                </div>

                {/* Step 1: Goal Input */}
                {createStep === 1 && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px", fontWeight: 700 }}>Step 1: Set Campaign Goal</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
                      Describe the business target of this campaign. The AI copywriter will generate high-performing message copy and templates tailored to this target.
                    </p>
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Campaign Goal description</label>
                      <textarea 
                        placeholder="e.g. invite VIP coffee drinkers to try the new dark roast with a 15% WhatsApp discount this Friday..."
                        className={styles.formTextarea}
                        style={{ height: "120px" }}
                        value={aiGoal}
                        onChange={(e) => setAiGoal(e.target.value)}
                        required
                      />
                    </div>
                  </motion.div>
                )}

                {/* Step 2: AI Recommendations */}
                {createStep === 2 && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px", fontWeight: 700 }}>Step 2: Review AI Copy Drafts</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "16px" }}>
                      Choose one of the generated copy drafts below. Selecting a draft automatically populates the campaign template.
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      {aiDrafts.map((draft, idx) => (
                        <div 
                          key={idx}
                          onClick={() => selectDraftAndAdvance(draft)}
                          style={{
                            background: "rgba(255,255,255,0.01)",
                            border: "1px dashed var(--border-light)",
                            padding: "16px",
                            borderRadius: "8px",
                            fontSize: "0.85rem",
                            color: "var(--text-main)",
                            cursor: "pointer",
                            transition: "all 0.2s"
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.borderColor = "var(--secondary)"}
                          onMouseLeave={(e) => e.currentTarget.style.borderColor = "var(--border-light)"}
                        >
                          "{draft}"
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {/* Step 3: Target Audience */}
                {createStep === 3 && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px", fontWeight: 700 }}>Step 3: Define Target Audience</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
                      Select the customer segment you want to target with this campaign.
                    </p>
                    
                    <div className={styles.formGroup}>
                      <label className={styles.formLabel}>Target Audience Segment</label>
                      <select 
                        className={styles.formSelect}
                        value={cSegment}
                        onChange={(e) => setCSegment(e.target.value)}
                        required
                      >
                        <option value="">Select Target Segment</option>
                        {segments.map((seg) => (
                          <option key={seg.id} value={seg.id}>
                            {seg.name} ({seg.audienceSize} shoppers)
                          </option>
                        ))}
                      </select>
                    </div>

                    {cSegment && (
                      <div style={{ marginTop: "16px", padding: "12px", background: "rgba(255,255,255,0.01)", borderRadius: "6px", border: "1px solid var(--border-light)", fontSize: "0.8rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
                        <Target size={14} style={{ color: "var(--secondary)" }} /> Targeted audience count: <strong>{segments.find(s => s.id === cSegment)?.audienceSize || 0} shoppers</strong>.
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Step 4: Channel Selection / AI Campaign Strategist Recommendations */}
                {createStep === 4 && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px", fontWeight: 700 }}>Step 4: AI Campaign Strategist Recommendations</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
                      AI has audited segment interaction fatigue and computed optimal communication sequences.
                    </p>

                    {strategistLoading ? (
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "60px", gap: "16px" }}>
                        <div className={styles.shimmerBg} style={{ width: "48px", height: "48px", borderRadius: "50%" }}></div>
                        <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", fontStyle: "italic" }}>AURA AI is finding the optimal communication channels & reach metrics...</p>
                      </div>
                    ) : strategistData ? (
                      <div>
                        {!showManualChannelSelector ? (
                          <div>
                            {/* ARS Header Card */}
                            <div style={{ display: "flex", gap: "20px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border-light)", padding: "20px", borderRadius: "10px", alignItems: "center", marginBottom: "20px" }}>
                              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                                <div style={{ 
                                  width: "72px", 
                                  height: "72px", 
                                  borderRadius: "50%", 
                                  border: "4px solid rgba(6, 182, 212, 0.2)", 
                                  borderTopColor: "var(--secondary)", 
                                  display: "flex", 
                                  alignItems: "center", 
                                  justifyContent: "center",
                                  fontSize: "1.5rem",
                                  fontWeight: 800,
                                  color: "white",
                                  boxShadow: "0 0 15px rgba(6, 182, 212, 0.15)",
                                  background: "rgba(0,0,0,0.2)"
                                }}>
                                  {strategistData.arsScore}
                                </div>
                                <span style={{ fontSize: "0.6rem", textTransform: "uppercase", color: "var(--text-dimmed)", fontWeight: 700, letterSpacing: "0.05em" }}>Aura Score</span>
                              </div>

                              <div style={{ flex: 1 }}>
                                <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" }}>
                                  <span className={styles.badge} style={{ background: "rgba(255,255,255,0.03)", color: "white", fontSize: "0.75rem", border: "1px solid var(--border-light)", padding: "2px 8px" }}>
                                    {strategistData.lifecycleStage}
                                  </span>
                                  <span className={styles.badge} style={{ background: "rgba(16, 185, 129, 0.08)", color: "#10b981", fontSize: "0.75rem", fontWeight: 700, border: "1px solid rgba(16,185,129,0.15)", padding: "2px 8px" }}>
                                    AI Confidence: {strategistData.confidence}%
                                  </span>
                                </div>
                                <h5 style={{ color: "white", fontSize: "1.1rem", fontWeight: 700, marginBottom: "4px" }}>
                                  Recommended Journey: <span style={{ color: "var(--secondary)", textTransform: "uppercase" }}>{strategistData.recommendedChannel} Sequence</span>
                                </h5>
                                <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                                  Expected Conversion: <strong>{strategistData.conversionRateEstimate}</strong> • Lift: <strong style={{ color: "var(--success)" }}>{strategistData.expectedLift}</strong>
                                </p>
                              </div>
                            </div>

                            {/* Fatigue Warn Alert */}
                            {strategistData.fatigueScore > 35 && (
                              <div style={{ display: "flex", gap: "10px", alignItems: "flex-start", background: "rgba(245, 158, 11, 0.05)", border: "1px solid rgba(245, 158, 11, 0.2)", padding: "12px 16px", borderRadius: "8px", marginBottom: "20px", fontSize: "0.8rem", color: "#f59e0b" }}>
                                <span style={{ fontSize: "1rem" }}>⚠️</span>
                                <div>
                                  <strong style={{ display: "block", marginBottom: "2px" }}>Channel Fatigue Warning ({strategistData.fatigueLevel} Fatigue: {strategistData.fatigueScore}/100)</strong>
                                  Target shoppers show moderate to high communication saturation. Recommending alternative fallback sequence to prevent churn.
                                </div>
                              </div>
                            )}

                            {/* Explainable AI reasoning */}
                            <div style={{ marginBottom: "20px" }}>
                              <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", fontWeight: 700, display: "block", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Explainable AI Strategy Reasoning</span>
                              <ul style={{ paddingLeft: "16px", margin: 0, display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.8rem", color: "#e2e8f0", lineHeight: 1.4 }}>
                                {strategistData.reasoning.map((r: string, idx: number) => (
                                  <li key={idx} style={{ listStyleType: "circle" }}>{r}</li>
                                ))}
                              </ul>
                            </div>

                            {/* Journey Timeline */}
                            <div style={{ marginBottom: "20px" }}>
                              <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", fontWeight: 700, display: "block", marginBottom: "10px", textTransform: "uppercase", letterSpacing: "0.05em" }}>Recommended Multi-Channel Journey Planner Timeline</span>
                              <div style={{ display: "flex", flexDirection: "column", gap: "10px", background: "rgba(0,0,0,0.15)", padding: "16px", borderRadius: "8px", border: "1px solid var(--border-light)" }}>
                                {strategistData.journey.map((step: any, idx: number) => (
                                  <div key={idx} style={{ display: "flex", gap: "12px", alignItems: "flex-start", position: "relative" }}>
                                    {idx < strategistData.journey.length - 1 && (
                                      <div style={{ position: "absolute", left: "20px", top: "28px", bottom: "-18px", width: "2px", borderLeft: "2px dashed rgba(255,255,255,0.08)" }} />
                                    )}
                                    <div style={{ 
                                      width: "42px", 
                                      height: "28px", 
                                      borderRadius: "14px", 
                                      background: step.channel === "email" ? "rgba(59, 130, 246, 0.1)" : step.channel === "whatsapp" ? "rgba(16, 185, 129, 0.1)" : step.channel === "sms" ? "rgba(245, 158, 11, 0.1)" : "rgba(139, 92, 246, 0.1)",
                                      color: step.channel === "email" ? "#3b82f6" : step.channel === "whatsapp" ? "#10b981" : step.channel === "sms" ? "#f59e0b" : "#a78bfa",
                                      fontSize: "0.65rem",
                                      fontWeight: 800,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      border: "1px solid rgba(255,255,255,0.03)",
                                      textTransform: "uppercase",
                                      flexShrink: 0
                                    }}>
                                      Day {step.day}
                                    </div>
                                    <div style={{ flex: 1, fontSize: "0.8rem", color: "var(--text-main)", paddingTop: "4px" }}>
                                      <strong style={{ color: "white", textTransform: "uppercase", fontSize: "0.75rem", marginRight: "6px" }}>{step.channel}:</strong>
                                      <span style={{ color: "var(--text-muted)" }}>{step.reason}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div>
                            {/* Manual Channel Grid */}
                            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "16px" }}>
                              Manually override AURA and select a single channel for this broadcast campaign:
                            </p>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
                              {[
                                { id: "whatsapp", name: "WhatsApp Business", desc: "Best for immediate high-engagement triggers", icon: <MessageSquare size={16} style={{ color: "#10b981" }} /> },
                                { id: "sms", name: "Transactional SMS", desc: "Best fallback coverage for low-connectivity", icon: <Smartphone size={16} style={{ color: "#f59e0b" }} /> },
                                { id: "email", name: "Email Address", desc: "Best for detailed letters and long templates", icon: <Mail size={16} style={{ color: "#3b82f6" }} /> },
                                { id: "rcs", name: "RCS Rich Messaging", desc: "Rich images and interactive action buttons", icon: <MessageCircle size={16} style={{ color: "#8b5cf6" }} /> }
                              ].map((chan) => (
                                <div 
                                  key={chan.id}
                                  onClick={() => setCChannel(chan.id)}
                                  style={{
                                    padding: "16px",
                                    borderRadius: "8px",
                                    border: cChannel === chan.id ? "1px solid var(--secondary)" : "1px solid var(--border-light)",
                                    background: cChannel === chan.id ? "rgba(6, 182, 212, 0.03)" : "rgba(255,255,255,0.01)",
                                    cursor: "pointer",
                                    transition: "all 0.2s"
                                  }}
                                >
                                  <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "4px" }}>
                                    <span style={{ display: "flex", alignItems: "center" }}>{chan.icon}</span>
                                    <span style={{ color: "#fff", fontWeight: 700, fontSize: "0.9rem" }}>{chan.name}</span>
                                  </div>
                                  <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)" }}>{chan.desc}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Override button */}
                        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
                          <button
                            type="button"
                            onClick={() => setShowManualChannelSelector(!showManualChannelSelector)}
                            style={{ background: "none", border: "none", color: "var(--primary-hover)", textDecoration: "underline", fontSize: "0.75rem", cursor: "pointer" }}
                          >
                            {showManualChannelSelector ? "➔ Apply AI Recommended Sequence" : "⚙️ Customize Campaign Channels Manually"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", textAlign: "center", padding: "40px" }}>
                        Select a target segment in Step 3 to audit strategy.
                      </p>
                    )}
                  </motion.div>
                )}

                {/* Step 5: Final Review & Message */}
                {createStep === 5 && (
                  <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}>
                    <h4 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px", fontWeight: 700 }}>Step 5: Final Review & Campaign Setup</h4>
                    <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
                      Confirm campaign name and edit the personalized template copy before saving.
                    </p>

                    <div className={styles.formGroup} style={{ marginBottom: "16px" }}>
                      <label className={styles.formLabel}>Campaign Name</label>
                      <input 
                        type="text" 
                        placeholder="June Coffee Blast" 
                        className={styles.formInput} 
                        value={cName}
                        onChange={(e) => setCName(e.target.value)}
                        required
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <label className={styles.formLabel}>Message Template Body</label>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)" }}>
                          Variables: {"{{name}}"}, {"{{location}}"}
                        </span>
                      </div>
                      <textarea 
                        className={styles.formTextarea}
                        value={cTemplate}
                        onChange={(e) => setCTemplate(e.target.value)}
                        required
                      />
                    </div>
                  </motion.div>
                )}

              </div>

              {/* Wizard Footer Controls */}
              <div className={styles.modalFooter} style={{ display: "flex", justifyContent: "space-between" }}>
                <div>
                  {createStep > 1 && (
                    <button 
                      type="button" 
                      onClick={() => setCreateStep((prev) => (prev - 1) as any)}
                      className={styles.btnSecondary}
                    >
                      Previous Step
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  {createStep === 1 && (
                    <button 
                      type="button" 
                      onClick={handleAiCopywrite}
                      disabled={!aiGoal.trim() || aiLoading}
                      className={styles.btnAi}
                    >
                      {aiLoading ? "Thinking..." : "Generate AI Strategy ➔"}
                    </button>
                  )}

                  {createStep > 1 && createStep < 5 && (
                    <button 
                      type="button" 
                      onClick={() => setCreateStep((prev) => (prev + 1) as any)}
                      className={styles.btnSecondary}
                      disabled={createStep === 3 && !cSegment}
                    >
                      Next Step ➔
                    </button>
                  )}

                  {createStep === 5 && (
                    <button 
                      type="submit" 
                      className={styles.btnPrimary}
                      disabled={saving || !cName || !cSegment || !cTemplate}
                    >
                      {saving ? "Deploying..." : "Deploy Campaign Strategy"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
