"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "./page.module.css";
import Dashboard from "../components/Dashboard";
import Shoppers from "../components/Shoppers";
import Segments from "../components/Segments";
import Campaigns from "../components/Campaigns";
import Simulator from "../components/Simulator";
import Copilot from "../components/Copilot";
import Journeys from "../components/Journeys";
import InteractiveBackground from "../components/InteractiveBackground";
import UploadData from "../components/UploadData";
import AuraCharacter from "../components/AuraCharacter";
import { 
  LayoutDashboard, 
  Users, 
  Target, 
  Megaphone, 
  GitFork, 
  UploadCloud, 
  Terminal, 
  Sparkles, 
  RefreshCw,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

export default function Home() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "shoppers" | "segments" | "campaigns" | "simulator" | "journeys" | "upload">("dashboard");
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(true);

  // Lifted Copilot Chat States
  const [copilotMessages, setCopilotMessages] = useState<any[]>([]);
  const [copilotExecutionSteps, setCopilotExecutionSteps] = useState<any[]>([]);

  // Global toast state
  const [toast, setToast] = useState<{ message: string; type: "success" | "info" | "error" } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (message: string, type: "success" | "info" | "error" = "success") => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  // Database states
  const [stats, setStats] = useState<any>(null);
  const [shoppers, setShoppers] = useState<any[]>([]);
  const [segments, setSegments] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [journeys, setJourneys] = useState<any[]>([]);
  const [campaignAutofill, setCampaignAutofill] = useState<any>(null);

  // Loader helper to pull all database records
  const loadAllData = async () => {
    try {
      const [statsRes, shoppersRes, segmentsRes, campaignsRes, journeysRes] = await Promise.all([
        fetch("/api/dashboard/stats").then(res => res.json()),
        fetch("/api/shoppers").then(res => res.json()),
        fetch("/api/segments").then(res => res.json()),
        fetch("/api/campaigns").then(res => res.json()),
        fetch("/api/journeys").then(res => res.json())
      ]);

      if (statsRes.success) setStats(statsRes.stats);
      if (shoppersRes.success) setShoppers(shoppersRes.customers);
      if (segmentsRes.success) setSegments(segmentsRes.segments);
      if (campaignsRes.success) setCampaigns(campaignsRes.campaigns);
      if (journeysRes.success) setJourneys(journeysRes.journeys);
    } catch (err) {
      console.error("Failed to load CRM data:", err);
    } finally {
      setLoading(false);
    }
  };

  // Save custom RFM Cohort as segment
  const handleSaveCohort = async (name: string, customerIds: string[]) => {
    let queryObj: any = { customerIdList: customerIds };
    
    if (name === "Champions") {
      queryObj = { segment: "Champion" };
    } else if (name === "Loyal Shoppers") {
      queryObj = { segment: "Loyal Customer" };
    } else if (name === "Sleepy VIPs") {
      queryObj = { segment: "At Risk" };
    } else if (name === "Cold Inactive") {
      queryObj = { segment: "Dormant" };
    }

    try {
      const response = await fetch("/api/segments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: `Custom cohort saved from RFM analysis.`,
          query: JSON.stringify(queryObj)
        })
      });
      const data = await response.json();
      if (data.success) {
        alert(`Successfully saved cohort "${name}" as segment!`);
        loadAllData();
      } else {
        alert(data.error || "Failed to save cohort");
      }
    } catch (err) {
      console.error("Failed to save cohort:", err);
      alert("Network error saving cohort");
    }
  };

  const handleAutofill = (data: any) => {
    setCampaignAutofill(data);
    setActiveTab("campaigns");
    setCopilotOpen(false);
  };

  // Lightweight polling helper for real-time progress updates
  const pollActiveData = async () => {
    try {
      const [statsRes, campaignsRes, journeysRes] = await Promise.all([
        fetch("/api/dashboard/stats").then(res => res.json()),
        fetch("/api/campaigns").then(res => res.json()),
        fetch("/api/journeys").then(res => res.json())
      ]);

      if (statsRes.success) setStats(statsRes.stats);
      if (campaignsRes.success) setCampaigns(campaignsRes.campaigns);
      if (journeysRes.success) setJourneys(journeysRes.journeys);
    } catch (err) {
      console.error("Failed to poll active CRM data:", err);
    }
  };

  // Run initial load on mount
  useEffect(() => {
    loadAllData();
  }, []);

  // Poll active data (stats, campaigns, journeys) every 3 seconds unconditionally
  // to drive the simulator background queue and update dashboard metrics in real-time.
  useEffect(() => {
    const interval = setInterval(() => {
      pollActiveData();
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  // Tab labels and icons mapping
  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
    { id: "shoppers", label: "Shoppers Directory", icon: <Users size={18} /> },
    { id: "segments", label: "Segments Manager", icon: <Target size={18} /> },
    { id: "campaigns", label: "Campaigns", icon: <Megaphone size={18} /> },
    { id: "journeys", label: "Journeys Architect", icon: <GitFork size={18} /> },
    { id: "upload", label: "Upload Data", icon: <UploadCloud size={18} /> },
    { id: "simulator", label: "Simulator Console", icon: <Terminal size={18} /> }
  ] as const;

  return (
    <main className={styles.appContainer}>
      <InteractiveBackground />
      {/* Sidebar Navigation */}
      <div 
        className={styles.sidebar}
        style={{
          width: sidebarCollapsed ? "76px" : "260px",
          padding: sidebarCollapsed ? "24px 8px" : "24px 16px",
          transition: "all 0.3s cubic-bezier(0.16, 1, 0.3, 1)"
        }}
      >
        <div 
          className={styles.brand}
          style={{
            justifyContent: sidebarCollapsed ? "center" : "space-between",
            paddingBottom: "24px"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <svg 
              width="24" 
              height="24" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              style={{ color: "white", filter: "drop-shadow(0 0 8px var(--primary-glow))" }}
            >
              <path d="M12 2L2 22h20L12 2z" />
              <path d="M12 2v20" />
              <path d="M12 12L2 22" />
              <path d="M12 12l10 10" />
            </svg>
            {!sidebarCollapsed && (
              <span style={{ fontSize: "1.3rem", fontWeight: 800, letterSpacing: "-0.04em", color: "#fff", fontFamily: "var(--font-sans)" }}>
                AI-CRM
              </span>
            )}
          </div>
          <button 
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              cursor: "pointer",
              padding: "4px",
              display: sidebarCollapsed ? "none" : "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1rem"
            }}
            title="Collapse sidebar"
          >
            <ChevronLeft size={16} />
          </button>
        </div>

        {sidebarCollapsed && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: "16px" }}>
            <button 
              onClick={() => setSidebarCollapsed(false)}
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid var(--border-light)",
                borderRadius: "6px",
                color: "var(--text-muted)",
                cursor: "pointer",
                padding: "6px 12px",
                fontSize: "0.8rem"
              }}
              title="Expand sidebar"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}

        <div className={styles.nav}>
          {tabs.map((tab) => (
            <div
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`${styles.navItem} ${activeTab === tab.id ? styles.navItemActive : ""}`}
              style={{
                justifyContent: sidebarCollapsed ? "center" : "flex-start",
                padding: sidebarCollapsed ? "12px 0" : "12px",
                borderRadius: "8px",
                transition: "all 0.2s ease"
              }}
              title={sidebarCollapsed ? tab.label : undefined}
            >
              <span className={styles.navIcon} style={{ margin: sidebarCollapsed ? 0 : "0 8px 0 0", fontSize: "1.2rem", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {tab.icon}
              </span>
              {!sidebarCollapsed && <span>{tab.label}</span>}
            </div>
          ))}
        </div>

        {/* Sidebar Footer with AURA Assistant trigger */}
        <div className={styles.sidebarFooter} style={{ padding: sidebarCollapsed ? "16px 0 0 0" : "16px 8px 0 8px" }}>
          <button 
            onClick={() => setCopilotOpen(!copilotOpen)}
            className={styles.copilotToggle}
            style={{
              justifyContent: "center",
              padding: sidebarCollapsed ? "12px 0" : "12px 16px",
              width: "100%",
              borderColor: "rgba(0, 196, 180, 0.4)",
              boxShadow: "0 0 10px rgba(0, 196, 180, 0.1)"
            }}
            id="aura-trigger-btn"
            title="AURA AI Assistant"
          >
            <span><Sparkles size={16} /></span>
            {!sidebarCollapsed && <span style={{ marginLeft: "8px", fontWeight: 600 }}>AURA Assistant</span>}
          </button>
        </div>
      </div>

      {/* Main Workspace content */}
      <div className={styles.mainContent}>
        <div className={styles.header}>
          <h2 className={styles.pageTitle}>
            {tabs.find(t => t.id === activeTab)?.label}
          </h2>
          <div className={styles.headerActions}>
            <button 
              onClick={async () => {
                setLoading(true);
                await loadAllData();
                showToast("CRM Database refreshed successfully", "success");
              }} 
              className={`${styles.btn} ${styles.btnSecondary}`}
              style={{ height: "36px", padding: "0 12px", display: "flex", alignItems: "center", gap: "6px" }}
            >
              <RefreshCw size={14} /> Refresh Data
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: "16px" }}>
            <div className={styles.shimmerBg} style={{ width: "64px", height: "64px", borderRadius: "50%" }}></div>
            <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>Loading AI-CRM Database...</p>
          </div>
        ) : (
          <div className={styles.scrollArea}>
            {activeTab === "dashboard" && stats && (
              <Dashboard stats={stats} onRefresh={loadAllData} onSaveCohort={handleSaveCohort} showToast={showToast} />
            )}
            {activeTab === "shoppers" && (
              <Shoppers shoppers={shoppers} />
            )}
            {activeTab === "segments" && (
              <Segments segments={segments} onRefresh={loadAllData} />
            )}
            {activeTab === "campaigns" && (
              <Campaigns 
                campaigns={campaigns} 
                segments={segments} 
                onRefresh={loadAllData} 
                autofillData={campaignAutofill} 
                onClearAutofill={() => setCampaignAutofill(null)} 
              />
            )}
            {activeTab === "journeys" && (
              <Journeys journeys={journeys} segments={segments} onRefresh={loadAllData} />
            )}
            {activeTab === "upload" && (
              <UploadData onUploadSuccess={loadAllData} />
            )}
            {activeTab === "simulator" && (
              <Simulator onDatabaseReseed={loadAllData} />
            )}
          </div>
        )}

        {/* AI Copilot Slide Drawer */}
        <AnimatePresence>
          {copilotOpen && (
            <Copilot 
              isOpen={copilotOpen} 
              onClose={() => setCopilotOpen(false)} 
              onRefreshStats={loadAllData}
              onAutofill={handleAutofill}
              messages={copilotMessages}
              setMessages={setCopilotMessages}
              executionSteps={copilotExecutionSteps}
              setExecutionSteps={setCopilotExecutionSteps}
            />
          )}
        </AnimatePresence>

        <AuraCharacter 
          onClick={() => setCopilotOpen(!copilotOpen)} 
          isOpen={copilotOpen} 
        />
      </div>

      {/* Global Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            style={{
              position: "fixed",
              bottom: "32px",
              left: "32px",
              zIndex: 99999,
              background: "rgba(10, 20, 24, 0.92)",
              backdropFilter: "blur(12px)",
              border: toast.type === "success" ? "1px solid rgba(16, 185, 129, 0.4)" : toast.type === "error" ? "1px solid rgba(239, 68, 68, 0.4)" : "1px solid rgba(6, 182, 212, 0.4)",
              boxShadow: toast.type === "success" ? "0 8px 30px rgba(16, 185, 129, 0.15)" : toast.type === "error" ? "0 8px 30px rgba(239, 68, 68, 0.15)" : "0 8px 30px rgba(6, 182, 212, 0.15)",
              padding: "12px 18px",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              color: "white"
            }}
          >
            <span style={{ fontSize: "1rem" }}>
              {toast.type === "success" ? "🟢" : toast.type === "error" ? "🔴" : "⚡"}
            </span>
            <span style={{ fontSize: "0.825rem", fontWeight: 600 }}>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
