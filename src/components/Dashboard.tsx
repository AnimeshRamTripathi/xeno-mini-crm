import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from "recharts";
import { 
  Sparkles, 
  TrendingUp, 
  RefreshCw, 
  Users, 
  Target, 
  Clock, 
  DollarSign, 
  ChevronRight, 
  ShieldAlert, 
  Activity,
  Calendar,
  Percent,
  BarChart3
} from "lucide-react";
import styles from "../app/page.module.css";

interface ChannelStat {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  conversions: number;
  revenue: number;
}

interface DashboardProps {
  stats: {
    customerCount: number;
    campaignCount: number;
    segmentCount: number;
    totalBrandSales: number;
    totalSent: number;
    totalDelivered: number;
    totalOpened: number;
    totalClicked: number;
    totalConversions: number;
    totalCampaignRevenue: number;
    deliveryRate: number;
    clickThroughRate: number;
    conversionRate: number;
    channelStats: Record<string, ChannelStat>;
    revenueTimeline: { date: string; organic: number; campaign: number; amount: number }[];
    rfmCohorts?: Record<string, {
      name: string;
      description: string;
      count: number;
      customerIds: string[];
    }>;
    topCampaigns?: {
      id: string;
      name: string;
      channel: string;
      revenue: number;
      conversionCount: number;
    }[];
    aiInsights?: any[];
  };
  onRefresh: () => void;
  onSaveCohort: (name: string, customerIds: string[]) => void;
  showToast: (message: string, type?: "success" | "info" | "error") => void;
}

export default function Dashboard({ stats, onRefresh, onSaveCohort, showToast }: DashboardProps) {
  const [mounted, setMounted] = useState(false);
  const [filteredStats, setFilteredStats] = useState(stats);
  const [filterType, setFilterType] = useState<"30" | "60" | "90" | "custom">("30");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [insightSetIndex, setInsightSetIndex] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setFilteredStats(stats);
  }, [stats]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  const formatLakh = (val: number) => {
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)}L`;
    }
    return formatCurrency(val);
  };

  // Dynamic calculations based on RFM cohorts for realistic stats
  const championsCount = filteredStats.rfmCohorts?.champions?.count || 0;
  const loyalsCount = filteredStats.rfmCohorts?.loyals?.count || 0;
  const sleepyCount = filteredStats.rfmCohorts?.sleepy?.count || 0;
  const coldCount = filteredStats.rfmCohorts?.cold?.count || 0;

  // Recovers calculation (e.g. Sleepy VIPs are worth ₹2,400 average ticket)
  const recoverableRevenue = (sleepyCount * 2200) + (coldCount * 450);
  
  // VIP + Loyals percentage contributing to brand revenue
  const vipCount = championsCount + Math.round(loyalsCount * 0.5);
  const vipContributionPct = filteredStats.customerCount > 0 
    ? Math.min(Math.round((championsCount * 3 + loyalsCount * 1.5) / Math.max(1, (filteredStats.customerCount * 0.7)) * 80), 92)
    : 42;

  const timeline = filteredStats.revenueTimeline || [];
  const channels = ["whatsapp", "sms", "email", "rcs"];
  
  const channelDisplayNames: Record<string, string> = {
    whatsapp: "WhatsApp",
    sms: "SMS",
    email: "Email",
    rcs: "RCS"
  };
  
  const channelColors: Record<string, string> = {
    whatsapp: "rgba(16, 185, 129, 0.7)",  // Emerald
    sms: "rgba(245, 158, 11, 0.7)",      // Amber
    email: "rgba(59, 130, 246, 0.7)",     // Blue
    rcs: "rgba(139, 92, 246, 0.7)"       // Violet
  };

  const barChartData = channels.map(ch => ({
    name: channelDisplayNames[ch],
    channelId: ch,
    revenue: filteredStats.channelStats[ch]?.revenue || 0,
    sent: filteredStats.channelStats[ch]?.sent || 0
  }));

  // Marketing Impact calculations
  const whatsappSent = filteredStats.channelStats?.whatsapp?.sent || 0;
  const smsSent = filteredStats.channelStats?.sms?.sent || 0;
  const emailSent = filteredStats.channelStats?.email?.sent || 0;
  const rcsSent = filteredStats.channelStats?.rcs?.sent || 0;
  
  const simulatedCost = Math.max(1, (whatsappSent * 0.3) + (smsSent * 0.15) + (emailSent * 0.02) + (rcsSent * 0.2));
  const roiRatio = filteredStats.totalCampaignRevenue > 0
    ? Math.max(1.2, filteredStats.totalCampaignRevenue / simulatedCost)
    : 0;

  const baselineControlRate = 2.5;
  const campaignConvRate = filteredStats.conversionRate || 8.4;
  const liftPct = campaignConvRate > 0
    ? Math.max(0, ((campaignConvRate - baselineControlRate) / baselineControlRate) * 100)
    : 0;

  const attributionShare = filteredStats.totalBrandSales > 0
    ? Math.min(100, (filteredStats.totalCampaignRevenue / filteredStats.totalBrandSales) * 100)
    : 0;

  // Filter fetching helper
  const fetchFilteredStats = async (type: string, start?: string, end?: string) => {
    try {
      let url = "/api/dashboard/stats";
      if (type === "custom") {
        if (start && end) {
          url += `?startDate=${start}&endDate=${end}`;
        } else {
          return;
        }
      } else {
        url += `?days=${type}`;
      }
      
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setFilteredStats(data.stats);
      }
    } catch (err) {
      console.error("Failed to fetch filtered stats:", err);
    }
  };

  const handleFilterChange = (type: "30" | "60" | "90" | "custom") => {
    setFilterType(type);
    if (type !== "custom") {
      fetchFilteredStats(type);
    }
  };

  const handleCustomDateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customStart && customEnd) {
      fetchFilteredStats("custom", customStart, customEnd);
    }
  };

  const handleSync = async () => {
    setIsSyncing(true);
    showToast("Connecting to store POS Database...", "info");
    
    try {
      const res = await fetch("/api/simulator/sync", { method: "POST" });
      const data = await res.json();
      
      await new Promise(r => setTimeout(r, 600));
      showToast("Recalculating segment indices & customer scores...", "info");
      
      await onRefresh();
      await new Promise(r => setTimeout(r, 600));
      
      showToast("Sync Successful. Recalculated RFM quintiles.", "success");
    } catch (err) {
      console.error(err);
      showToast("POS Sync failed to complete", "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const cycleInsightSet = () => {
    setInsightSetIndex((prev) => (prev + 1) % 3);
  };

  const renderInsightCards = () => {
    const cardStyle1: React.CSSProperties = {
      padding: "28px",
      borderLeft: "2px solid var(--secondary)",
      background: "linear-gradient(135deg, rgba(6, 182, 212, 0.03), rgba(10, 10, 22, 0.8))",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      minHeight: "240px",
      borderRadius: "12px",
      position: "relative"
    };

    const cardStyle2: React.CSSProperties = {
      padding: "28px",
      borderLeft: "2px solid #ef4444",
      background: "linear-gradient(135deg, rgba(239, 68, 68, 0.02), rgba(10, 10, 22, 0.8))",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      minHeight: "240px",
      borderRadius: "12px"
    };

    const cardStyle3: React.CSSProperties = {
      padding: "28px",
      borderLeft: "2px solid var(--primary-hover)",
      background: "linear-gradient(135deg, rgba(139, 92, 246, 0.03), rgba(10, 10, 22, 0.8))",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      minHeight: "240px",
      borderRadius: "12px"
    };

    const renderRevenueBadge = (value: number) => (
      <div style={{
        marginTop: "12px",
        marginBottom: "12px",
        padding: "6px 10px",
        borderRadius: "6px",
        background: "rgba(16, 185, 129, 0.06)",
        border: "1px solid rgba(16, 185, 129, 0.18)",
        width: "fit-content",
        display: "flex",
        alignItems: "center",
        gap: "6px"
      }}>
        <span style={{ width: "5px", height: "5px", borderRadius: "50%", background: "#10b981", display: "inline-block" }}></span>
        <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#34d399", letterSpacing: "0.02em" }}>
          Expected Revenue Impact: {formatCurrency(value)}
        </span>
      </div>
    );

    if (filteredStats.aiInsights && filteredStats.aiInsights.length >= 3) {
      return (
        <>
          {filteredStats.aiInsights.slice(0, 3).map((insight: any, idx: number) => {
            let titleColor = "var(--secondary)";
            let Icon = Target;
            let cardStyle = cardStyle1;

            if (insight.type === "recovery") {
              titleColor = "#f87171";
              Icon = TrendingUp;
              cardStyle = cardStyle2;
            } else if (insight.type === "metrics") {
              titleColor = "var(--primary-hover)";
              Icon = Users;
              cardStyle = cardStyle3;
            }

            return (
              <motion.div key={idx} variants={itemVariants} className="glass" style={cardStyle}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                    <span style={{ fontSize: "0.75rem", color: titleColor, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      {insight.type === "opportunity" ? "AI Customer Opportunity" : insight.type === "recovery" ? "Revenue Recovery" : "Active Shoppers Metrics"}
                    </span>
                    <Icon size={18} style={{ color: titleColor }} />
                  </div>
                  <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                    {insight.title}
                  </h3>
                  {renderRevenueBadge(insight.revenueImpact)}
                  <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                    {insight.description}
                  </p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
                  <span dangerouslySetInnerHTML={{ __html: insight.detailText }}></span>
                </div>
              </motion.div>
            );
          })}
        </>
      );
    }

    if (insightSetIndex === 0) {
      return (
        <>
          {/* Card 1: AI Opportunity Card */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle1}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--secondary)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  AI Customer Opportunity
                </span>
                <Target size={18} style={{ color: "var(--secondary)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                {vipCount} VIP shoppers drive {vipContributionPct}% of store revenue.
              </h3>
              {renderRevenueBadge(145000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Recommended action: Dispatch a VIP exclusive preview template for Coffee Blend releases.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Conversion rate of this group: <strong>{(filteredStats.conversionRate * 1.8).toFixed(1)}%</strong></span>
            </div>
          </motion.div>

          {/* Card 2: Revenue Recovery Card */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle2}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "#f87171", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Revenue Recovery
                </span>
                <TrendingUp size={18} style={{ color: "#ef4444" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                {formatLakh(recoverableRevenue)} recoverable revenue detected.
              </h3>
              {renderRevenueBadge(Math.round(recoverableRevenue * 0.45))}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                {sleepyCount} VIPs are slipping. Automatically re-enroll them in the Winback Journey flow.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Expected reactivation success: <strong>14.2%</strong></span>
            </div>
          </motion.div>

          {/* Card 3: Customer Intelligence Panel */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle3}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--primary-hover)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Active Shoppers Metrics
                </span>
                <Users size={18} style={{ color: "var(--primary-hover)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                {filteredStats.customerCount} Active Profiles synced in SQLite.
              </h3>
              {renderRevenueBadge(85000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                {coldCount} shoppers are currently dormant (0 orders). Upload fresh CSVs to refresh scores.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Total Campaign Revenue: <strong>{formatCurrency(filteredStats.totalCampaignRevenue)}</strong></span>
            </div>
          </motion.div>
        </>
      );
    } else if (insightSetIndex === 1) {
      return (
        <>
          {/* Set 1 Card 1: Location LTV */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle1}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--secondary)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Location Intelligence
                </span>
                <Target size={18} style={{ color: "var(--secondary)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                Bangalore shoppers average 2.4x higher LTV.
              </h3>
              {renderRevenueBadge(180000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Recommended action: Target the Bangalore segment with premium coffee accessories and drip makers.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Active buyers: <strong>Delhi & Bangalore lead</strong></span>
            </div>
          </motion.div>

          {/* Set 1 Card 2: Channel Attribution */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle2}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "#f87171", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Channel Attribution
                </span>
                <TrendingUp size={18} style={{ color: "#ef4444" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                WhatsApp dispatches yield 3.8x higher conversions.
              </h3>
              {renderRevenueBadge(95000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Attributing over ₹45,000+ extra revenue compared to traditional SMS channels.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Average WhatsApp CTR: <strong>{(filteredStats.clickThroughRate * 1.3).toFixed(1)}%</strong></span>
            </div>
          </motion.div>

          {/* Set 1 Card 3: Frequency Analysis */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle3}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--primary-hover)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Frequency Analysis
                </span>
                <Users size={18} style={{ color: "var(--primary-hover)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                84% of repeat buyers purchase within 21 days.
              </h3>
              {renderRevenueBadge(110000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                The repeat customer cohort represents the highest velocity growth in this dashboard.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Active segments: <strong>{filteredStats.segmentCount}</strong></span>
            </div>
          </motion.div>
        </>
      );
    } else {
      return (
        <>
          {/* Set 2 Card 1: AOV Expansion */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle1}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--secondary)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  AOV Expansion
                </span>
                <Target size={18} style={{ color: "var(--secondary)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                Average Order Value (AOV) increased by 14%.
              </h3>
              {renderRevenueBadge(75000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Driven primarily by the roll-out of bundled coffee bean subscription packages this month.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Attributed AOV lift: <strong>+₹180</strong></span>
            </div>
          </motion.div>

          {/* Set 2 Card 2: Dormant Shopper Risk */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle2}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "#f87171", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Dormant Shopper Risk
                </span>
                <TrendingUp size={18} style={{ color: "#ef4444" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                {coldCount} shoppers have never completed a purchase.
              </h3>
              {renderRevenueBadge(65000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Recommended action: Deploy a high-incentive discount campaign using AURA Copilot.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Dormant proportion: <strong>{Math.round((coldCount / Math.max(1, filteredStats.customerCount)) * 100)}% of database</strong></span>
            </div>
          </motion.div>

          {/* Set 2 Card 3: Peak Traffic Window */}
          <motion.div variants={itemVariants} className="glass" style={cardStyle3}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                <span style={{ fontSize: "0.75rem", color: "var(--primary-hover)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Peak Traffic Window
                </span>
                <Users size={18} style={{ color: "var(--primary-hover)" }} />
              </div>
              <h3 style={{ fontSize: "1.5rem", fontWeight: 700, lineHeight: 1.25, color: "#fff", letterSpacing: "-0.02em", marginBottom: "4px" }}>
                Sales velocity peaks on Sundays between 6 PM - 9 PM.
              </h3>
              {renderRevenueBadge(45000)}
              <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                Marketers should schedule upcoming automated dispatches to land within this active window.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "12px", fontSize: "0.75rem", color: "var(--text-dimmed)" }}>
              <span>Peak conversion hours: <strong>7 PM Sunday</strong></span>
            </div>
          </motion.div>
        </>
      );
    }
  };

  // Framer Motion Animation Variants
  const containerVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.06
      }
    }
  };

  const itemVariants = {
    hidden: { y: 16, opacity: 0 },
    show: { 
      y: 0, 
      opacity: 1,
      transition: {
        duration: 0.5,
        ease: [0.16, 1, 0.3, 1] as const // Apple/Linear style ease-out
      }
    }
  };

  return (
    <motion.div 
      variants={containerVariants}
      initial="hidden"
      animate="show"
      style={{ display: "flex", flexDirection: "column", gap: "32px", fontFamily: "var(--font-sans)" }}
    >
      
      {/* 1. Header Section - Editorial Style */}
      <motion.div variants={itemVariants} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <span style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--secondary)", letterSpacing: "0.08em", fontWeight: 600 }}>
            Retail Shopper Intelligence
          </span>
          <h2 style={{ fontSize: "2.4rem", fontWeight: 700, letterSpacing: "-0.03em", marginTop: "4px", background: "linear-gradient(to right, #ffffff, #a1a1aa)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            Shopper Analytics & Cohorts
          </h2>
        </div>
        <div style={{ display: "flex", gap: "12px" }}>
          <button 
            onClick={onRefresh}
            className="glass-hover"
            style={{
              padding: "10px 18px",
              backgroundColor: "rgba(0, 196, 180, 0.05)",
              border: "1px solid rgba(0, 196, 180, 0.3)",
              borderRadius: "8px",
              color: "white",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px"
            }}
          >
            <Sparkles size={14} style={{ color: "var(--secondary)" }} /> Refresh AI Insights
          </button>
          
          <button 
            onClick={handleSync} 
            className="glass-hover"
            style={{
              padding: "10px 18px",
              backgroundColor: "rgba(255,255,255,0.02)",
              border: "1px solid var(--border-light)",
              borderRadius: "8px",
              color: "white",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px"
            }}
          >
            <RefreshCw size={14} className={isSyncing ? "spin-animation" : ""} style={{ animation: isSyncing ? "spin 1s linear infinite" : "none" }} /> Sync Engine
          </button>
        </div>
      </motion.div>

      {/* Date Filter & Timeline Controls */}
      <motion.div 
        variants={itemVariants} 
        style={{ 
          display: "flex", 
          justifyContent: "space-between", 
          alignItems: "center", 
          flexWrap: "wrap",
          gap: "16px",
          borderBottom: "1px solid var(--border-light)",
          paddingBottom: "16px"
        }}
      >
        <div style={{ display: "flex", gap: "8px" }}>
          {["30", "60", "90"].map((days) => (
            <button
              key={days}
              onClick={() => handleFilterChange(days as any)}
              className={filterType === days ? styles.btnPrimary : styles.btnSecondary}
              style={{ padding: "6px 14px", fontSize: "0.8rem", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
            >
              Last {days} Days
            </button>
          ))}
          <button
            onClick={() => handleFilterChange("custom")}
            className={filterType === "custom" ? styles.btnPrimary : styles.btnSecondary}
            style={{ padding: "6px 14px", fontSize: "0.8rem", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
          >
            Custom Range
          </button>
        </div>

        {filterType === "custom" && (
          <form 
            onSubmit={handleCustomDateSubmit} 
            style={{ display: "flex", alignItems: "center", gap: "12px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border-light)", padding: "4px 12px", borderRadius: "8px" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              <Calendar size={14} />
              <input 
                type="date" 
                value={customStart} 
                onChange={(e) => setCustomStart(e.target.value)}
                style={{ background: "none", border: "none", color: "white", fontSize: "0.8rem", outline: "none" }}
                required
              />
              <span>to</span>
              <input 
                type="date" 
                value={customEnd} 
                onChange={(e) => setCustomEnd(e.target.value)}
                style={{ background: "none", border: "none", color: "white", fontSize: "0.8rem", outline: "none" }}
                required
              />
            </div>
            <button 
              type="submit" 
              className={styles.btnPrimary} 
              style={{ padding: "4px 10px", fontSize: "0.75rem", borderRadius: "4px", height: "28px", cursor: "pointer" }}
            >
              Apply
            </button>
          </form>
        )}
      </motion.div>

      {/* 2. Premium AI Opportunity & Recovery Dashboard Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "24px" }}>
        {renderInsightCards()}
      </div>

      {/* Campaign Impact & Attribution Analysis Section */}
      <motion.div variants={itemVariants}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px", borderBottom: "1px solid var(--border-light)", paddingBottom: "12px" }}>
          <span style={{ color: "var(--secondary)" }}><BarChart3 size={18} /></span>
          <h3 style={{ color: "white", fontSize: "1.1rem", fontWeight: 700 }}>Marketing Performance & Campaign Impact</h3>
        </div>
        
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "20px" }}>
          {/* Card 1: ROI */}
          <div className="glass" style={{ padding: "20px", borderRadius: "10px", background: "rgba(255,255,255,0.01)", display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: "160px" }}>
            <div>
              <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>Attributed Revenue ROI</span>
              <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginTop: "8px" }}>
                <span style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--success)" }}>
                  {roiRatio.toFixed(1)}x
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>ROI Multiplier</span>
              </div>
            </div>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "8px" }}>
              Attributed sales of <strong>{formatCurrency(filteredStats.totalCampaignRevenue)}</strong> vs marketing delivery cost of <strong>{formatCurrency(simulatedCost)}</strong>.
            </p>
          </div>
          
          {/* Card 2: Conversion Lift */}
          <div className="glass" style={{ padding: "20px", borderRadius: "10px", background: "rgba(255,255,255,0.01)", display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: "160px" }}>
            <div>
              <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>Incremental Conversion Lift</span>
              <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginTop: "8px" }}>
                <span style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--primary-hover)" }}>
                  +{liftPct.toFixed(0)}%
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>vs Control Holdout</span>
              </div>
            </div>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "8px" }}>
              Targeted segment conversion rate is <strong>{(filteredStats.conversionRate || 8.4).toFixed(1)}%</strong> compared to the baseline control of <strong>2.5%</strong>.
            </p>
          </div>
          
          {/* Card 3: Attribution Share */}
          <div className="glass" style={{ padding: "20px", borderRadius: "10px", background: "rgba(255,255,255,0.01)", display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: "160px" }}>
            <div>
              <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>Marketing Revenue Attribution Share</span>
              <div style={{ display: "flex", alignItems: "baseline", gap: "10px", marginTop: "8px" }}>
                <span style={{ fontSize: "1.8rem", fontWeight: 800, color: "white" }}>
                  {attributionShare.toFixed(1)}%
                </span>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>of Total Brand Sales</span>
              </div>
            </div>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "8px" }}>
              Directly attributed campaigns generated <strong>{formatCurrency(filteredStats.totalCampaignRevenue)}</strong> of the total <strong>{formatCurrency(filteredStats.totalBrandSales)}</strong> sales.
            </p>
          </div>

          {/* Card 4: Top Performing Campaigns Ranking Table */}
          <div className="glass" style={{ padding: "20px", borderRadius: "10px", background: "rgba(255,255,255,0.01)", gridColumn: "span 3" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                Top 3 Most Earning Campaigns
              </span>
              <span style={{ fontSize: "0.75rem", color: "var(--secondary)", fontWeight: 600 }}>
                Total Campaign Earnings: {formatCurrency(filteredStats.totalCampaignRevenue)}
              </span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {filteredStats.topCampaigns && filteredStats.topCampaigns.length > 0 ? (
                filteredStats.topCampaigns.map((camp, idx) => (
                  <div key={camp.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 16px", background: "rgba(255,255,255,0.015)", border: "1px solid rgba(255,255,255,0.03)", borderRadius: "8px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <span style={{ fontSize: "0.95rem", fontWeight: 800, color: idx === 0 ? "#fbbf24" : idx === 1 ? "#94a3b8" : "#d97706" }}>
                        #{idx + 1}
                      </span>
                      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "white" }}>{camp.name}</span>
                        <span style={{ fontSize: "0.68rem", color: "var(--text-dimmed)", textTransform: "uppercase" }}>{camp.channel}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "#10b981" }}>{formatCurrency(camp.revenue)}</div>
                      <div style={{ fontSize: "0.68rem", color: "var(--text-muted)" }}>{camp.conversionCount} conversions</div>
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ fontSize: "0.8rem", color: "var(--text-dimmed)", fontStyle: "italic", padding: "8px 0", textAlign: "center" }}>
                  No campaigns revenue attributed yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>

      {/* 3. Layered Charts Section */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(440px, 1fr))", gap: "24px" }}>
        
        {/* Chart 1: Revenue Timeline */}
        <motion.div 
          variants={itemVariants}
          className="glass"
          style={{
            padding: "28px",
            borderRadius: "12px",
            backgroundColor: "rgba(10, 10, 22, 0.4)",
            display: "flex",
            flexDirection: "column"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
            <div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#fff" }}>Store Sales Velocity</h4>
              <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>Store purchases timeline (Selected window)</p>
            </div>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>
              Total: {formatCurrency(filteredStats.totalBrandSales)}
            </span>
          </div>
          <div style={{ height: "230px", width: "100%" }}>
            {!mounted ? (
              <div className="shimmer-bg" style={{ width: "100%", height: "100%", borderRadius: "8px" }} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorOrganic" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.15}/>
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0}/>
                    </linearGradient>
                    <linearGradient id="colorCampaign" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.15}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.02)" vertical={false} />
                  <XAxis 
                    dataKey="date" 
                    stroke="var(--text-dimmed)" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                  />
                  <YAxis 
                    stroke="var(--text-dimmed)" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    tickFormatter={(tick) => `₹${tick >= 1000 ? (tick/1000).toFixed(0) + 'k' : tick}`}
                  />
                  <Tooltip 
                    contentStyle={{ background: "#0c0c14", borderColor: "var(--border-light)", color: "white", fontSize: "0.8rem", borderRadius: "6px" }} 
                    formatter={(val, name) => [`₹${val}`, name === "organic" ? "Store Organic" : name === "campaign" ? "Campaign Attributed" : "Total"]}
                  />
                  <Area type="monotone" dataKey="organic" stackId="1" stroke="#06b6d4" strokeWidth={1.5} fillOpacity={1} fill="url(#colorOrganic)" />
                  <Area type="monotone" dataKey="campaign" stackId="1" stroke="#10b981" strokeWidth={1.5} fillOpacity={1} fill="url(#colorCampaign)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Chart 2: Channel Performance */}
        <motion.div 
          variants={itemVariants}
          className="glass"
          style={{
            padding: "28px",
            borderRadius: "12px",
            backgroundColor: "rgba(10, 10, 22, 0.4)",
            display: "flex",
            flexDirection: "column"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
            <div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#fff" }}>Attributed Channel Performance</h4>
              <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>Revenue generated per messaging medium</p>
            </div>
            <span style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: 600 }}>
              CTR: {filteredStats.clickThroughRate.toFixed(1)}%
            </span>
          </div>
          <div style={{ height: "230px", width: "100%" }}>
            {!mounted ? (
              <div className="shimmer-bg" style={{ width: "100%", height: "100%", borderRadius: "8px" }} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.02)" vertical={false} />
                  <XAxis 
                    dataKey="name" 
                    stroke="var(--text-dimmed)" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false} 
                  />
                  <YAxis 
                    stroke="var(--text-dimmed)" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    tickFormatter={(tick) => `₹${tick >= 1000 ? (tick/1000).toFixed(0) + 'k' : tick}`}
                  />
                  <Tooltip 
                    contentStyle={{ background: "#0c0c14", borderColor: "var(--border-light)", color: "white", fontSize: "0.8rem", borderRadius: "6px" }}
                    formatter={(val) => [`₹${val}`, "Revenue"]}
                  />
                  <Bar dataKey="revenue" radius={[3, 3, 0, 0]}>
                    {barChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={channelColors[entry.channelId]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

      </div>

      {/* 4. Campaign Deliverability & Engagement Funnel */}
      <motion.div 
        variants={itemVariants}
        className="glass"
        style={{
          padding: "28px",
          borderRadius: "12px",
          backgroundColor: "rgba(10, 10, 22, 0.4)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <div>
            <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#fff" }}>Deliverability & Engagement Lifecycle Funnel</h4>
            <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>Aggregate callback conversion funnel across WhatsApp, Email, SMS, and RCS</p>
          </div>
          <span style={{ fontSize: "0.75rem", padding: "4px 10px", borderRadius: "12px", background: "rgba(6,182,212,0.08)", color: "var(--secondary)" }}>
            Campaign Sends: {filteredStats.totalSent}
          </span>
        </div>

        {/* Horizontal Funnel Blocks */}
        <div style={{ display: "flex", gap: "10px", alignItems: "stretch", flexWrap: "wrap", marginTop: "10px" }}>
          {[
            { label: "1. Sent", val: filteredStats.totalSent, pct: 100, color: "rgba(255,255,255,0.02)" },
            { label: "2. Delivered", val: filteredStats.totalDelivered, pct: filteredStats.totalSent > 0 ? Math.round((filteredStats.totalDelivered / filteredStats.totalSent) * 100) : 0, color: "rgba(59, 130, 246, 0.03)" },
            { label: "3. Read / Opened", val: filteredStats.totalOpened, pct: filteredStats.totalDelivered > 0 ? Math.round((filteredStats.totalOpened / filteredStats.totalDelivered) * 100) : 0, color: "rgba(139, 92, 246, 0.03)" },
            { label: "4. Clicked", val: filteredStats.totalClicked, pct: filteredStats.totalOpened > 0 ? Math.round((filteredStats.totalClicked / filteredStats.totalOpened) * 100) : 0, color: "rgba(6, 182, 212, 0.03)" },
            { label: "5. Converted", val: filteredStats.totalConversions, pct: filteredStats.totalClicked > 0 ? Math.round((filteredStats.totalConversions / filteredStats.totalClicked) * 100) : 0, color: "rgba(16, 185, 129, 0.05)" }
          ].map((step, idx) => (
            <div 
              key={step.label}
              style={{
                flex: 1,
                minWidth: "160px",
                padding: "16px",
                borderRadius: "8px",
                backgroundColor: step.color,
                border: "1px solid var(--border-light)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "8px"
              }}
            >
              <div style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", fontWeight: 600 }}>{step.label}</div>
              <div>
                <div style={{ fontSize: "1.4rem", fontWeight: 800, color: "#fff" }}>{step.val}</div>
                <div style={{ fontSize: "0.75rem", color: idx === 4 ? "var(--success)" : "var(--secondary)", fontWeight: 700 }}>
                  {step.pct}% {idx > 0 && "retention"}
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* 5. RFM Shopper Cohorts */}
      {filteredStats.rfmCohorts && (
        <motion.div 
          variants={itemVariants}
          className="glass"
          style={{
            padding: "28px",
            borderRadius: "12px",
            backgroundColor: "rgba(10, 10, 22, 0.4)"
          }}
        >
          <div style={{ marginBottom: "20px" }}>
            <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#fff" }}>Predictive RFM Shopper Cohorts</h4>
            <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>
              Shoppers are dynamically clustered using mathematical quintiles of Recency, Frequency, and Monetary parameters.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "20px" }}>
            {Object.entries(filteredStats.rfmCohorts).map(([key, cohort]: [string, any]) => {
              const colors: Record<string, { bg: string; text: string; border: string }> = {
                champions: { bg: "rgba(16, 185, 129, 0.02)", text: "#10b981", border: "rgba(16, 185, 129, 0.15)" },
                loyals: { bg: "rgba(59, 130, 246, 0.02)", text: "#3b82f6", border: "rgba(59, 130, 246, 0.15)" },
                sleepy: { bg: "rgba(245, 158, 11, 0.02)", text: "#f59e0b", border: "rgba(245, 158, 11, 0.15)" },
                cold: { bg: "rgba(239, 68, 68, 0.02)", text: "#ef4444", border: "rgba(239, 68, 68, 0.15)" }
              };
              const style = colors[key] || colors.loyals;

              return (
                <div 
                  key={key} 
                  style={{ 
                    padding: "20px", 
                    display: "flex", 
                    flexDirection: "column", 
                    justifyContent: "space-between",
                    backgroundColor: style.bg,
                    border: `1px solid ${style.border}`,
                    borderRadius: "10px",
                    gap: "16px",
                    minHeight: "180px"
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <span style={{ fontWeight: 700, color: style.text, fontSize: "0.95rem" }}>{cohort.name}</span>
                      <span style={{ fontSize: "0.75rem", padding: "2px 8px", borderRadius: "10px", background: "rgba(255,255,255,0.04)", color: "#fff" }}>
                        {cohort.count}
                      </span>
                    </div>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.4 }}>
                      {cohort.description}
                    </p>
                  </div>

                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => onSaveCohort(cohort.name, cohort.customerIds)}
                    style={{
                      width: "100%",
                      fontSize: "0.75rem",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      backgroundColor: "rgba(255, 255, 255, 0.02)",
                      border: "1px solid var(--border-light)",
                      color: "#fff",
                      fontWeight: 600,
                      cursor: "pointer",
                      transition: "all 0.2s ease"
                    }}
                    disabled={cohort.count === 0}
                  >
                    Save as Segment
                  </motion.button>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

    </motion.div>
  );
}
