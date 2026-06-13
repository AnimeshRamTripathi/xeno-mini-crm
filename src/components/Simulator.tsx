import React, { useEffect, useState, useRef } from "react";
import styles from "../app/page.module.css";
import { RefreshCw, AlertTriangle } from "lucide-react";

interface SimLog {
  id: string;
  timestamp: string;
  level: string;
  message: string;
  meta: string | null;
}

interface SimulatorProps {
  onDatabaseReseed: () => void;
}

export default function Simulator({ onDatabaseReseed }: SimulatorProps) {
  const [logs, setLogs] = useState<SimLog[]>([]);
  const [loading, setLoading] = useState(false);
  const consoleRef = useRef<HTMLDivElement>(null);
  const [shouldAutoScroll, setShouldAutoScroll] = useState(true);

  // Fetch logs from API
  const fetchLogs = async () => {
    try {
      const response = await fetch("/api/simulator/logs");
      const data = await response.json();
      if (data.success && data.logs) {
        setLogs([...data.logs].reverse());
      }
    } catch (err) {
      console.error("Failed to fetch simulator logs:", err);
    }
  };

  // Poll logs every 1.5 seconds
  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 1500);
    return () => clearInterval(interval);
  }, []);

  // Monitor user scroll behavior to toggle auto-scrolling
  const handleScroll = () => {
    const container = consoleRef.current;
    if (container) {
      // If client is close to the bottom (within 100px), enable auto-scroll. Otherwise disable it.
      const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 100;
      setShouldAutoScroll(isAtBottom);
    }
  };

  // Auto scroll container if shouldAutoScroll is true
  useEffect(() => {
    if (shouldAutoScroll && consoleRef.current) {
      consoleRef.current.scrollTop = consoleRef.current.scrollHeight;
    }
  }, [logs, shouldAutoScroll]);

  // Reseed Database
  const handleReseed = async () => {
    if (!confirm("Are you sure you want to reseed the database? This will clear all data and restore mock shoppers.")) return;
    setLoading(true);
    try {
      const response = await fetch("/api/ingest", { method: "POST" });
      const data = await response.json();
      if (data.success) {
        alert(data.message);
        onDatabaseReseed();
        fetchLogs();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Clear Console logs
  const handleClearLogs = async () => {
    try {
      const response = await fetch("/api/simulator/logs", { method: "DELETE" });
      const data = await response.json();
      if (data.success) {
        fetchLogs();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const formatTime = (tsStr: string) => {
    const d = new Date(tsStr);
    return d.toTimeString().split(" ")[0] + "." + String(d.getMilliseconds()).padStart(3, "0");
  };

  return (
    <div className={styles.animateFadeIn}>
      {/* Scoped CSS for Pipeline Animation */}
      <style dangerouslySetInnerHTML={{ __html: `
        .pipelineGrid {
          display: grid;
          grid-template-columns: 140px 1fr 140px 1fr 140px;
          align-items: center;
          gap: 12px;
          margin-bottom: 24px;
          text-align: center;
        }
        .nodeBox {
          padding: 12px;
          border-radius: 8px;
          font-size: 0.8rem;
          font-weight: 700;
          color: white;
          border: 1px solid var(--border-light);
          background: rgba(255,255,255,0.02);
          box-shadow: var(--shadow-main);
        }
        .nodeCRM {
          border-color: rgba(139, 92, 246, 0.4);
          background: rgba(139, 92, 246, 0.05);
          box-shadow: 0 0 10px rgba(139, 92, 246, 0.1);
        }
        .nodeGateway {
          border-color: rgba(6, 182, 212, 0.4);
          background: rgba(6, 182, 212, 0.05);
          box-shadow: 0 0 10px rgba(6, 182, 212, 0.1);
        }
        .nodeCallback {
          border-color: rgba(16, 185, 129, 0.4);
          background: rgba(16, 185, 129, 0.05);
          box-shadow: 0 0 10px rgba(16, 185, 129, 0.1);
        }
        .wire {
          height: 10px;
          position: relative;
          overflow: visible;
        }
        .wireLine {
          width: 100%;
          height: 2px;
          background: rgba(255,255,255,0.08);
          position: absolute;
          top: 4px;
          left: 0;
        }
        .packetRight {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #c084fc;
          box-shadow: 0 0 8px #c084fc;
          position: absolute;
          top: 1px;
          animation: travelRight 1.8s infinite linear;
        }
        .packetLeft {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #22d3ee;
          box-shadow: 0 0 8px #22d3ee;
          position: absolute;
          top: 1px;
          animation: travelLeft 1.8s infinite linear;
        }
        @keyframes travelRight {
          0% { left: 0%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { left: 100%; opacity: 0; }
        }
        @keyframes travelLeft {
          0% { right: 0%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { right: 100%; opacity: 0; }
        }
      `}} />

      {/* Network Pipeline visualizer */}
      <div className={styles.card} style={{ padding: "20px", marginBottom: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "white" }}>Two-Service Webhook Pipeline</span>
          <span className={styles.badge} style={{ background: "rgba(6, 182, 212, 0.08)", color: "#22d3ee", border: "1px solid rgba(6, 182, 212, 0.15)", fontSize: "0.7rem" }}>
            HTTP TUNNEL ACTIVE
          </span>
        </div>

        <div className="pipelineGrid">
          <div className="nodeBox nodeCRM">
            <div>CRM Server</div>
            <div style={{ fontSize: "0.7rem", opacity: 0.5, marginTop: "2px" }}>/campaigns/send</div>
          </div>
          
          <div className="wire">
            <div className="wireLine" />
            <div className="packetRight" />
          </div>

          <div className="nodeBox nodeGateway">
            <div>Channel Service</div>
            <div style={{ fontSize: "0.7rem", opacity: 0.5, marginTop: "2px" }}>/channel/send</div>
          </div>

          <div className="wire">
            <div className="wireLine" />
            <div className="packetLeft" />
          </div>

          <div className="nodeBox nodeCallback">
            <div>CRM Callback</div>
            <div style={{ fontSize: "0.7rem", opacity: 0.5, marginTop: "2px" }}>/crm/callback</div>
          </div>
        </div>
      </div>

      {/* Controls Card */}
      <div className={styles.card} style={{ padding: "24px", marginBottom: "24px" }}>
        <h3 style={{ color: "white", fontSize: "1.1rem", marginBottom: "8px" }}>Simulator Console Control Panel</h3>
        <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: "20px" }}>
          Observe how the Channel Service runs asynchronously. When a campaign goes out, it triggers simulated shopper actions over time, calling back into the CRM callback webhook with events like delivered, opened, clicked, and completed purchases.
        </p>

        <div style={{ display: "flex", gap: "12px" }}>
          <button 
            onClick={handleReseed} 
            className={`${styles.btn} ${styles.btnDanger}`}
            disabled={loading}
          >
            {loading ? "Reseeding..." : <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><AlertTriangle size={14} /> Seed/Reset Database</span>}
          </button>
          <button 
            onClick={handleClearLogs} 
            className={`${styles.btn} ${styles.btnSecondary}`}
          >
            Clear Console
          </button>
          <button 
            onClick={fetchLogs} 
            className={`${styles.btn} ${styles.btnSecondary}`}
            style={{ marginLeft: "auto" }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}><RefreshCw size={14} /> Refresh Logs</span>
          </button>
        </div>
      </div>

      {/* Terminal View Console */}
      <div className={styles.card} style={{ padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "white" }}>Simulation Engine Output Logs</span>
          <span className={styles.badge} style={{ background: "rgba(16, 185, 129, 0.08)", color: "#10b981", border: "1px solid rgba(16,185,129,0.2)", fontSize: "0.7rem" }}>
            ONLINE
          </span>
        </div>

        <div ref={consoleRef} className={styles.console} onScroll={handleScroll}>
          {logs.map((log) => {
            let logClass = styles.consoleInfo;
            if (log.level === "success") logClass = styles.consoleSuccess;
            else if (log.level === "warn") logClass = styles.consoleWarn;
            else if (log.level === "error") logClass = styles.consoleError;

            return (
              <div key={log.id} className={`${styles.consoleLine} ${logClass}`}>
                <span className={styles.consoleTime}>[{formatTime(log.timestamp)}]</span>
                <span className={styles.consoleLevel}>{log.level}</span>
                <span className={styles.consoleMsg}>
                  {log.message}
                  {log.meta && (
                    <span style={{ display: "block", fontSize: "0.75rem", opacity: 0.6, marginTop: "2px", fontFamily: "var(--font-mono)" }}>
                      Meta: {log.meta}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
