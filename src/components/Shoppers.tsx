import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import styles from "../app/page.module.css";
import { AlertTriangle, TrendingUp, Crown, Mail, Phone, MapPin, ShoppingBag } from "lucide-react";

interface Order {
  orderId: string;
  amount: number;
  product: string;
  category: string;
  purchaseDate: string;
  createdAt: string;
}

interface CommLog {
  id: string;
  campaignId: string;
  recipient: string;
  channel: string;
  message: string;
  status: string;
  errorDetail?: string | null;
  updatedAt: string;
  createdAt: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  gender: string;
  preferredCategory: string;
  age: number | string;
  totalOrders: number;
  totalSpend: number;
  segment: string;
  rScore: number;
  fScore: number;
  mScore: number;
  lastPurchaseDate: string | null;
  orders: Order[];
  communications: CommLog[];
}

interface ShoppersProps {
  shoppers: Customer[];
}

export default function Shoppers({ shoppers }: ShoppersProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [selectedShopper, setSelectedShopper] = useState<Customer | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [shopperCache, setShopperCache] = useState<Record<string, Customer>>({});

  // Format currency
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(val);
  };

  // Format Lakh
  const formatLakh = (val: number) => {
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)}L`;
    }
    return formatCurrency(val);
  };

  // Format date
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  // Format date short
  const formatDateShort = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  };

  // Helper to parse JSON items safely
  const parseItems = (itemsStr: string): string[] => {
    try {
      return JSON.parse(itemsStr);
    } catch (_) {
      return [itemsStr];
    }
  };

  // Dynamically extract unique categories from shoppers list
  const uniqueCategories = Array.from(
    new Set(
      shoppers
        .map((s) => s.preferredCategory)
        .filter((cat): cat is string => !!cat && cat.toLowerCase() !== "none" && cat.toLowerCase() !== "any")
    )
  ).sort();

  // Filter local shoppers list based on search and category
  const filtered = shoppers.filter((s) => {
    const matchesSearch = 
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search) ||
      s.location.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !category || s.preferredCategory.toLowerCase() === category.toLowerCase();
    return matchesSearch && matchesCategory;
  });

  // Calculate dynamic intelligence stats
  const dormantCount = shoppers.filter(s => s.segment === "Dormant").length;
  const vipCount = shoppers.filter(s => s.segment === "VIP Customer" || s.segment === "Champion").length;
  const totalSpendAll = shoppers.reduce((sum, s) => sum + s.totalSpend, 0);
  const vipSpendAll = shoppers.filter(s => s.segment === "VIP Customer" || s.segment === "Champion").reduce((sum, s) => sum + s.totalSpend, 0);
  const vipRevenuePct = totalSpendAll > 0 ? Math.round((vipSpendAll / totalSpendAll) * 100) : 42;

  const dormantOrAtRiskCount = shoppers.filter(s => s.segment === "Dormant" || s.segment === "At Risk").length;
  const recoverableRevenueVal = dormantOrAtRiskCount * 2200; // estimated ticket recovery size

  // Initials generator
  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Deterministic color gradient based on name hash
  const getAvatarGradient = (name: string) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    const h1 = Math.abs(hash % 360);
    const h2 = (h1 + 60) % 360;
    return `linear-gradient(135deg, hsl(${h1}, 65%, 45%) 0%, hsl(${h2}, 75%, 35%) 100%)`;
  };

  // On-demand customer details loader to prevent P2029 limits error
  const handleSelectShopper = async (shopper: Customer) => {
    const cached = shopperCache[shopper.id];
    if (cached) {
      setSelectedShopper(cached);
      setLoadingDetails(false);
    } else {
      setSelectedShopper({
        ...shopper,
        orders: [],
        communications: []
      });
      setLoadingDetails(true);
    }

    try {
      const response = await fetch(`/api/shoppers?id=${shopper.id}`);
      const data = await response.json();
      if (data.success && data.customer) {
        setShopperCache(prev => ({
          ...prev,
          [shopper.id]: data.customer
        }));
        setSelectedShopper(data.customer);
      }
    } catch (err) {
      console.error("Failed to load shopper details:", err);
    } finally {
      setLoadingDetails(false);
    }
  };

  // Segment Badge UI helper
  const getSegmentBadge = (segment: string) => {
    let bg = "rgba(139, 92, 246, 0.06)";
    let color = "#c084fc";
    let border = "1px solid rgba(139, 92, 246, 0.2)";

    switch (segment.toLowerCase()) {
      case "champion":
        bg = "rgba(16, 185, 129, 0.08)";
        color = "#34d399";
        border = "1px solid rgba(16, 185, 129, 0.25)";
        break;
      case "vip customer":
        bg = "rgba(99, 102, 241, 0.08)";
        color = "#818cf8";
        border = "1px solid rgba(99, 102, 241, 0.25)";
        break;
      case "loyal customer":
        bg = "rgba(6, 182, 212, 0.08)";
        color = "#22d3ee";
        border = "1px solid rgba(6, 182, 212, 0.25)";
        break;
      case "at risk":
        bg = "rgba(245, 158, 11, 0.08)";
        color = "#fbbf24";
        border = "1px solid rgba(245, 158, 11, 0.25)";
        break;
      case "dormant":
        bg = "rgba(107, 114, 128, 0.08)";
        color = "#9ca3af";
        border = "1px solid rgba(107, 114, 128, 0.25)";
        break;
      case "new customer":
        bg = "rgba(167, 139, 250, 0.08)";
        color = "#a78bfa";
        border = "1px solid rgba(167, 139, 250, 0.25)";
        break;
    }

    return (
      <span className={styles.badge} style={{ background: bg, color, border }}>
        {segment}
      </span>
    );
  };

  // Category Badge UI helper
  const getCategoryBadge = (cat: string) => {
    if (!cat || cat.toLowerCase() === "none") {
      return (
        <span className={styles.badge} style={{ background: "rgba(255,255,255,0.02)", color: "#6b7280", border: "1px solid rgba(255,255,255,0.03)" }}>
          None
        </span>
      );
    }

    let bg = "";
    let color = "";
    
    switch (cat.toLowerCase()) {
      case "coffee":
        bg = "rgba(245, 158, 11, 0.06)";
        color = "#f59e0b";
        break;
      case "apparel":
        bg = "rgba(139, 92, 246, 0.06)";
        color = "#a78bfa";
        break;
      case "beauty":
        bg = "rgba(236, 72, 153, 0.06)";
        color = "#f472b6";
        break;
      case "activewear":
        bg = "rgba(6, 182, 212, 0.06)";
        color = "#22d3ee";
        break;
      case "snacks":
        bg = "rgba(239, 68, 68, 0.06)";
        color = "#f87171";
        break;
      case "fast food":
        bg = "rgba(249, 115, 22, 0.06)";
        color = "#fb923c";
        break;
      case "beverages":
        bg = "rgba(59, 130, 246, 0.06)";
        color = "#60a5fa";
        break;
      case "dairy":
        bg = "rgba(16, 185, 129, 0.06)";
        color = "#34d399";
        break;
      case "travel":
        bg = "rgba(14, 165, 233, 0.06)";
        color = "#38bdf8";
        break;
      case "accessories":
        bg = "rgba(168, 85, 247, 0.06)";
        color = "#c084fc";
        break;
      default:
        // Hash code to deterministic curated HSL color
        let hash = 0;
        for (let i = 0; i < cat.length; i++) {
          hash = cat.charCodeAt(i) + ((hash << 5) - hash);
        }
        const hue = Math.abs(hash % 360);
        bg = `hsla(${hue}, 70%, 50%, 0.06)`;
        color = `hsl(${hue}, 80%, 70%)`;
    }
    
    return (
      <span className={styles.badge} style={{ background: bg, color, border: "1px solid rgba(255,255,255,0.04)" }}>
        {cat}
      </span>
    );
  };

  // Visual RFM Mini Indicator
  const renderRFMScore = (r: number, f: number, m: number) => {
    const scores = [r, f, m];
    const scoreCodes = ["R", "F", "M"];
    
    return (
      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
        {scores.map((score, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }}>
            <span style={{ fontSize: "0.6rem", color: "var(--text-dimmed)", fontWeight: 700, letterSpacing: "0.05em" }}>
              {scoreCodes[i]}
            </span>
            <div style={{ display: "flex", gap: "1px" }}>
              {[1, 2, 3, 4, 5].map((num) => (
                <div 
                  key={num} 
                  style={{
                    width: "3px",
                    height: "7px",
                    borderRadius: "0.5px",
                    background: num <= score 
                      ? (i === 0 ? "var(--primary-hover)" : i === 1 ? "var(--secondary)" : "#10b981") 
                      : "rgba(255,255,255,0.04)"
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  // Detailed RFM Panel
  const renderRFMDetails = (r: number, f: number, m: number) => {
    const scoreLabels = [
      { name: "Recency (R)", val: r, desc: r >= 4 ? "Purchased recently" : r >= 3 ? "Average purchase interval" : "Inactive customer", color: "var(--primary-hover)" },
      { name: "Frequency (F)", val: f, desc: f >= 4 ? "Frequent repeat orders" : f >= 2 ? "Multi-purchase user" : "One-off buyer", color: "var(--secondary)" },
      { name: "Monetary (M)", val: m, desc: m >= 4 ? "Premium basket spend" : m >= 3 ? "Average basket spend" : "Low basket spend", color: "#10b981" }
    ];

    return (
      <div style={{ 
        display: "flex", 
        flexDirection: "column", 
        gap: "12px", 
        background: "rgba(255,255,255,0.015)", 
        padding: "16px", 
        borderRadius: "10px", 
        border: "1px solid rgba(255,255,255,0.04)" 
      }}>
        <div style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 700 }}>
          RFM Cohort Scoring Breakdown
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {scoreLabels.map((item) => (
            <div key={item.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "white" }}>{item.name}</span>
                <span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{item.desc}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginLeft: "auto" }}>
                <div style={{ display: "flex", gap: "2.5px" }}>
                  {[1, 2, 3, 4, 5].map((num) => (
                    <div 
                      key={num} 
                      style={{
                        width: "6px",
                        height: "11px",
                        borderRadius: "1px",
                        background: num <= item.val ? item.color : "rgba(255,255,255,0.04)"
                      }}
                    />
                  ))}
                </div>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: item.color, width: "32px", textAlign: "right" }}>
                  {item.val}/5
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  // Timeline Order Item component
  const getOrderTimelineItem = (order: Order) => {
    return (
      <div key={order.orderId} className="timeline-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <div style={{ fontWeight: 600, color: "white", fontSize: "0.85rem" }}>
              {order.product}
            </div>
            <span style={{ fontSize: "0.72rem", color: "var(--text-dimmed)" }}>
              ID: {order.orderId} • {formatDateShort(order.purchaseDate)}
            </span>
          </div>
          <span style={{ fontWeight: 700, color: "var(--secondary)", fontSize: "0.9rem" }}>
            {formatCurrency(order.amount)}
          </span>
        </div>
      </div>
    );
  };

  // Framer Motion Staggered Variants
  const listVariants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.03
      }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const }
    }
  };

  return (
    <div className={styles.animateFadeIn} style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
      
      {/* Component Styles Injection */}
      <style dangerouslySetInnerHTML={{ __html: `
        .intelligence-banner {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 16px;
        }
        .intel-card {
          background: rgba(10, 10, 22, 0.4);
          border: 1px solid rgba(255, 255, 255, 0.04);
          border-radius: 12px;
          padding: 16px 20px;
          display: flex;
          align-items: center;
          gap: 16px;
          transition: all 0.3s ease;
        }
        .intel-card:hover {
          border-color: rgba(255, 255, 255, 0.08);
          background: rgba(16, 16, 35, 0.5);
          transform: translateY(-1px);
        }
        .intel-icon {
          width: 40px;
          height: 40px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid rgba(255, 255, 255, 0.04);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.25rem;
        }
        .intel-content {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .intel-value {
          font-family: var(--font-sans);
          font-weight: 700;
          font-size: 1.05rem;
          color: white;
        }
        .intel-label {
          font-size: 0.75rem;
          color: var(--text-muted);
        }
        .shoppers-card-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .shopper-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 20px;
          background: rgba(10, 10, 22, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.04);
          border-radius: 12px;
          transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
          cursor: pointer;
          position: relative;
          overflow: hidden;
        }
        .shopper-card::before {
          content: "";
          position: absolute;
          top: 0;
          left: 0;
          width: 3px;
          height: 100%;
          background: transparent;
          transition: all 0.2s ease;
        }
        .shopper-card:hover {
          background: rgba(20, 20, 42, 0.6);
          border-color: rgba(255, 255, 255, 0.08);
          transform: translateY(-1px);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
        }
        .shopper-card.selected {
          background: rgba(139, 92, 246, 0.04);
          border-color: rgba(139, 92, 246, 0.25);
        }
        .shopper-card.selected::before {
          background: var(--primary);
        }
        .shopper-avatar {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          color: white;
          font-size: 0.95rem;
          letter-spacing: 0.05em;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.06);
        }
        .shopper-info-block {
          display: flex;
          align-items: center;
          gap: 16px;
          flex: 1;
        }
        .shopper-details {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .shopper-name-row {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .shopper-name {
          font-family: var(--font-sans);
          font-size: 0.95rem;
          font-weight: 600;
          color: white;
        }
        .shopper-joined {
          font-size: 0.72rem;
          color: var(--text-dimmed);
        }
        .shopper-meta {
          font-size: 0.8rem;
          color: var(--text-muted);
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .dot-separator {
          color: var(--text-dimmed);
          opacity: 0.5;
        }
        .shopper-badges {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 320px;
        }
        .shopper-revenue {
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          text-align: right;
          width: 140px;
          gap: 3px;
        }
        .shopper-spend {
          font-size: 0.95rem;
          font-weight: 700;
          color: var(--secondary);
        }
        .shopper-orders-count {
          font-size: 0.75rem;
          color: var(--text-muted);
        }
        .shopper-rfm {
          display: flex;
          align-items: center;
          gap: 12px;
          width: 150px;
          justify-content: flex-end;
        }
        .shopper-drawer {
          position: absolute;
          top: 0;
          right: 0;
          width: 500px;
          height: 100%;
          background: rgba(8, 8, 18, 0.96);
          backdrop-filter: var(--glass-filter);
          border-left: 1px solid rgba(255, 255, 255, 0.05);
          box-shadow: -10px 0 40px rgba(0, 0, 0, 0.8);
          z-index: 101;
          display: flex;
          flex-direction: column;
        }
        .drawer-overlay {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0, 0, 0, 0.6);
          backdrop-filter: blur(4px);
          z-index: 100;
        }
        .drawer-timeline {
          display: flex;
          flex-direction: column;
          gap: 14px;
          position: relative;
          padding-left: 20px;
          margin-top: 10px;
        }
        .drawer-timeline::before {
          content: "";
          position: absolute;
          top: 4px;
          bottom: 4px;
          left: 4px;
          width: 1px;
          background: rgba(255, 255, 255, 0.06);
        }
        .timeline-node {
          position: relative;
        }
        .timeline-dot {
          position: absolute;
          left: -20px;
          top: 14px;
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: var(--primary);
          box-shadow: 0 0 6px var(--primary-glow);
          border: 2px solid #080812;
        }
        .timeline-card {
          background: rgba(255, 255, 255, 0.015);
          border: 1px solid rgba(255, 255, 255, 0.03);
          border-radius: 8px;
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          transition: all 0.2s ease;
        }
        .timeline-card:hover {
          background: rgba(255, 255, 255, 0.03);
          border-color: rgba(255, 255, 255, 0.06);
        }
        .drawer-header-avatar {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          color: white;
          font-size: 1.1rem;
          border: 1px solid rgba(255,255,255,0.1);
        }
        .shimmer-bg {
          background: linear-gradient(90deg, rgba(255,255,255,0.01) 25%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.01) 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s infinite linear;
        }
      `}} />

      {/* 1. Dynamic Customer Intelligence Banner */}
      <div className="intelligence-banner">
        <div className="intel-card">
          <span className="intel-icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}><AlertTriangle size={18} style={{ color: "#f59e0b" }} /></span>
          <div className="intel-content">
            <span className="intel-value">{dormantCount} dormant customers</span>
            <span className="intel-label">detected in inactive cohorts</span>
          </div>
        </div>
        <div className="intel-card">
          <span className="intel-icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}><TrendingUp size={18} style={{ color: "#ef4444" }} /></span>
          <div className="intel-content">
            <span className="intel-value">{formatLakh(recoverableRevenueVal)} recoverable revenue</span>
            <span className="intel-label">via automated win-back flows</span>
          </div>
        </div>
        <div className="intel-card">
          <span className="intel-icon" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}><Crown size={18} style={{ color: "#eab308" }} /></span>
          <div className="intel-content">
            <span className="intel-value">{vipCount} VIPs contribute {vipRevenuePct}% sales</span>
            <span className="intel-label">primary brand growth segment</span>
          </div>
        </div>
      </div>

      {/* 2. Search & Category Filters Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.searchBox} style={{ flex: 1, maxWidth: "400px" }}>
          <span>🔍</span>
          <input 
            type="text" 
            placeholder="Search by name, email, city..." 
            value={search} 
            onChange={(e) => setSearch(e.target.value)} 
          />
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>
            Showing {filtered.length} of {shoppers.length} profiles
          </span>
          
          <select 
            className={styles.filterSelect}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All Categories</option>
            {uniqueCategories.map(cat => (
              <option key={cat} value={cat.toLowerCase()}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. Shoppers Rich Rows Grid */}
      <motion.div 
        className="shoppers-card-list"
        variants={listVariants}
        initial="hidden"
        animate="show"
      >
        {filtered.length > 0 ? (
          filtered.map((shopper) => {
            const avatarGrad = getAvatarGradient(shopper.name);
            const initials = getInitials(shopper.name);
            const isSelected = selectedShopper?.id === shopper.id;

            return (
              <motion.div
                key={shopper.id}
                variants={cardVariants}
                onClick={() => handleSelectShopper(shopper)}
                className={`shopper-card ${isSelected ? "selected" : ""}`}
              >
                {/* Left section: Identity */}
                <div className="shopper-info-block">
                  <div className="shopper-avatar" style={{ background: avatarGrad }}>
                    {initials}
                  </div>
                  <div className="shopper-details">
                    <div className="shopper-name-row">
                      <span className="shopper-name">{shopper.name}</span>
                      {shopper.lastPurchaseDate && (
                        <span className="shopper-joined">
                          Active {formatDateShort(shopper.lastPurchaseDate)}
                        </span>
                      )}
                    </div>
                    <div className="shopper-meta">
                      <span>{shopper.email}</span>
                      <span className="dot-separator">•</span>
                      <span>{shopper.location}</span>
                    </div>
                  </div>
                </div>

                {/* Middle section: Badges */}
                <div className="shopper-badges">
                  {getSegmentBadge(shopper.segment)}
                  {getCategoryBadge(shopper.preferredCategory)}
                </div>

                {/* RFM Mini Indicator */}
                <div className="shopper-rfm">
                  {renderRFMScore(shopper.rScore, shopper.fScore, shopper.mScore)}
                </div>

                {/* Right section: Total spend */}
                <div className="shopper-revenue">
                  <span className="shopper-spend">{formatCurrency(shopper.totalSpend)}</span>
                  <span className="shopper-orders-count">
                    {shopper.totalOrders} {shopper.totalOrders === 1 ? "order" : "orders"}
                  </span>
                </div>
              </motion.div>
            );
          })
        ) : (
          <div className="glass" style={{ padding: "48px", textAlign: "center", color: "var(--text-dimmed)" }}>
            <span style={{ fontSize: "2rem", display: "block", marginBottom: "12px" }}>🔍</span>
            No shoppers matched your query or filter category.
          </div>
        )}
      </motion.div>

      {/* 4. Shopper Details Drawer (Stripe/Vercel styling) */}
      <AnimatePresence>
        {selectedShopper && (
          <>
            <motion.div 
              className="drawer-overlay" 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedShopper(null)} 
            />
            <motion.div 
              className="shopper-drawer"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 24, stiffness: 180 }}
            >
              {/* Drawer Header */}
              <div className={styles.drawerHeader}>
                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                  <div 
                    className="drawer-header-avatar" 
                    style={{ background: getAvatarGradient(selectedShopper.name) }}
                  >
                    {getInitials(selectedShopper.name)}
                  </div>
                  <div>
                    <h3 style={{ fontSize: "1.25rem", color: "white", fontWeight: 700, margin: 0 }}>
                      {selectedShopper.name}
                    </h3>
                    <p style={{ fontSize: "0.75rem", color: "var(--text-dimmed)", margin: "2px 0 0 0" }}>
                      ID: {selectedShopper.id}
                    </p>
                  </div>
                </div>
                <button className={styles.drawerClose} onClick={() => setSelectedShopper(null)}>×</button>
              </div>

              {/* Drawer Body */}
              <div className={styles.drawerBody}>
                
                {/* Segment Summary Badge */}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {getSegmentBadge(selectedShopper.segment)}
                  {getCategoryBadge(selectedShopper.preferredCategory)}
                  <span className={styles.badge} style={{ background: "rgba(255,255,255,0.03)", color: "white", border: "1px solid rgba(255,255,255,0.04)" }}>
                    {selectedShopper.gender === "M" ? "Male" : "Female"} • Age {selectedShopper.age}
                  </span>
                </div>

                {/* Intelligence Scorecard Grid */}
                <div>
                  <div className={styles.drawerSectionTitle} style={{ fontSize: "0.75rem", fontWeight: 700 }}>
                    Customer Intelligence Scorecard
                  </div>
                  <div className={styles.infoGrid} style={{ gridTemplateColumns: "repeat(2, 1fr)", gap: "12px" }}>
                    <div style={{ background: "rgba(255,255,255,0.015)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                      <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", display: "block", marginBottom: "4px" }}>LIFETIME VALUE</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "var(--secondary)" }}>
                        {formatCurrency(selectedShopper.totalSpend)}
                      </span>
                    </div>

                    <div style={{ background: "rgba(255,255,255,0.015)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                      <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", display: "block", marginBottom: "4px" }}>ORDER COUNT</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "white" }}>
                        {selectedShopper.totalOrders}
                      </span>
                    </div>

                    <div style={{ background: "rgba(255,255,255,0.015)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                      <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", display: "block", marginBottom: "4px" }}>AVERAGE TICKET (AOV)</span>
                      <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#10b981" }}>
                        {formatCurrency(selectedShopper.totalOrders > 0 ? selectedShopper.totalSpend / selectedShopper.totalOrders : 0)}
                      </span>
                    </div>

                    <div style={{ background: "rgba(255,255,255,0.015)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.03)" }}>
                      <span style={{ fontSize: "0.7rem", color: "var(--text-dimmed)", display: "block", marginBottom: "4px" }}>LOCATION / CITY</span>
                      <span style={{ fontSize: "1rem", fontWeight: 800, color: "white" }}>
                        {selectedShopper.location}
                      </span>
                    </div>
                  </div>
                </div>

                {/* RFM Cohort details */}
                {renderRFMDetails(selectedShopper.rScore, selectedShopper.fScore, selectedShopper.mScore)}

                {/* Order History timeline */}
                <div>
                  <div className={styles.drawerSectionTitle} style={{ fontSize: "0.75rem", fontWeight: 700 }}>
                    Purchase Timeline
                  </div>
                  <div className="drawer-timeline">
                    {loadingDetails ? (
                      <div className="timeline-card shimmer-bg" style={{ height: "64px", border: "1px solid rgba(255,255,255,0.03)", display: "flex", alignItems: "center", paddingLeft: "16px" }}>
                        <span style={{ color: "var(--text-dimmed)", fontSize: "0.75rem" }}>Loading transactions...</span>
                      </div>
                    ) : selectedShopper.orders.length > 0 ? (
                      selectedShopper.orders.map((order) => (
                        <div key={order.orderId} className="timeline-node">
                          <div className="timeline-dot" style={{ background: "var(--secondary)" }} />
                          {getOrderTimelineItem(order)}
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)", padding: "4px 0" }}>
                        No orders recorded for this profile.
                      </p>
                    )}
                  </div>
                </div>

                {/* Campaign History logs */}
                <div>
                  <div className={styles.drawerSectionTitle} style={{ fontSize: "0.75rem", fontWeight: 700 }}>
                    Campaign Interactions
                  </div>
                  <div className="drawer-timeline">
                    {loadingDetails ? (
                      <div className="timeline-card shimmer-bg" style={{ height: "64px", border: "1px solid rgba(255,255,255,0.03)", display: "flex", alignItems: "center", paddingLeft: "16px" }}>
                        <span style={{ color: "var(--text-dimmed)", fontSize: "0.75rem" }}>Loading interactions...</span>
                      </div>
                    ) : selectedShopper.communications.length > 0 ? (
                      selectedShopper.communications.map((comm) => {
                        let statusColor = "var(--text-dimmed)";
                        if (comm.status === "converted") statusColor = "#10b981";
                        else if (comm.status === "clicked" || comm.status === "opened") statusColor = "var(--secondary)";
                        else if (comm.status === "failed") statusColor = "var(--danger)";

                        return (
                          <div key={comm.id} className="timeline-node">
                            <div className="timeline-dot" style={{ background: statusColor }} />
                            <div className="timeline-card">
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", marginBottom: "4px" }}>
                                <span className={styles.badge} style={{ 
                                  background: comm.channel === "whatsapp" ? "rgba(16, 185, 129, 0.08)" :
                                              comm.channel === "sms" ? "rgba(245, 158, 11, 0.08)" :
                                              comm.channel === "email" ? "rgba(59, 130, 246, 0.08)" : "rgba(139, 92, 246, 0.08)",
                                  color: comm.channel === "whatsapp" ? "#10b981" :
                                         comm.channel === "sms" ? "#f59e0b" :
                                         comm.channel === "email" ? "#3b82f6" : "#8b5cf6",
                                  border: "1px solid rgba(255,255,255,0.03)",
                                  textTransform: "uppercase"
                                }}>
                                  {comm.channel}
                                </span>
                                
                                <span className={styles.badge} style={{ 
                                  background: "rgba(255, 255, 255, 0.02)", 
                                  color: statusColor,
                                  border: `1px solid ${statusColor}40`,
                                  fontSize: "0.68rem"
                                }}>
                                  {comm.status.toUpperCase()}
                                </span>
                              </div>
                              <p style={{ color: "white", fontSize: "0.8rem", margin: "4px 0", background: "rgba(0,0,0,0.15)", padding: "8px 10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.03)", fontStyle: "italic" }}>
                                "{comm.message}"
                              </p>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--text-dimmed)" }}>
                                <span>Sent {formatDate(comm.createdAt)}</span>
                                {comm.errorDetail && <span style={{ color: "var(--danger)" }}>{comm.errorDetail}</span>}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <p style={{ fontSize: "0.8rem", color: "var(--text-dimmed)", padding: "4px 0" }}>
                        No campaign interactions logged.
                      </p>
                    )}
                  </div>
                </div>

              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}
