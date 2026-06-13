import React, { useState, useRef } from "react";
import styles from "../app/page.module.css";
import { UploadCloud, CheckCircle, XCircle, Users, Package, AlertCircle } from "lucide-react";

interface UploadDataProps {
  onUploadSuccess: () => void;
}

interface FileState {
  file: File | null;
  isValid: boolean;
  columns: string[];
  missingColumns: string[];
  errorMessage: string;
}

export default function UploadData({ onUploadSuccess }: UploadDataProps) {
  const [customersFile, setCustomersFile] = useState<FileState>({
    file: null,
    isValid: false,
    columns: [],
    missingColumns: [],
    errorMessage: "",
  });

  const [ordersFile, setOrdersFile] = useState<FileState>({
    file: null,
    isValid: false,
    columns: [],
    missingColumns: [],
    errorMessage: "",
  });

  const [loading, setLoading] = useState(false);
  const [successResult, setSuccessResult] = useState<any | null>(null);
  const [generalError, setGeneralError] = useState("");

  const customersInputRef = useRef<HTMLInputElement>(null);
  const ordersInputRef = useRef<HTMLInputElement>(null);

  const [custDragOver, setCustDragOver] = useState(false);
  const [ordDragOver, setOrdDragOver] = useState(false);

  const requiredCustColumns = ["customerId", "name", "email", "phone", "city", "gender", "signupDate"];
  const requiredOrdColumns = ["orderId", "customerId", "product", "category", "amount", "purchaseDate"];

  // Client-side parser to read the header column list
  const validateHeaders = (text: string, required: string[]): { isValid: boolean; columns: string[]; missing: string[] } => {
    const lines = text.split(/\r?\n/);
    if (lines.length === 0 || !lines[0].trim()) {
      return { isValid: false, columns: [], missing: required };
    }
    
    // Parse CSV header line (accounting for simple quotes)
    const headerLine = lines[0];
    const columns = headerLine
      .split(",")
      .map(col => col.replace(/^"|"$/g, "").trim());

    const missing = required.filter(col => !columns.includes(col));
    return {
      isValid: missing.length === 0,
      columns,
      missing
    };
  };

  const handleFileChange = (file: File, type: "customers" | "orders") => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const required = type === "customers" ? requiredCustColumns : requiredOrdColumns;
      const validation = validateHeaders(text, required);

      const fileState: FileState = {
        file,
        isValid: validation.isValid,
        columns: validation.columns,
        missingColumns: validation.missing,
        errorMessage: validation.isValid ? "" : `Missing required columns: ${validation.missing.join(", ")}`
      };

      if (type === "customers") {
        setCustomersFile(fileState);
      } else {
        setOrdersFile(fileState);
      }
      setSuccessResult(null);
      setGeneralError("");
    };
    reader.readAsText(file);
  };

  const handleDragOver = (e: React.DragEvent, type: "customers" | "orders") => {
    e.preventDefault();
    if (type === "customers") setCustDragOver(true);
    else setOrdDragOver(true);
  };

  const handleDragLeave = (type: "customers" | "orders") => {
    if (type === "customers") setCustDragOver(false);
    else setOrdDragOver(false);
  };

  const handleDrop = (e: React.DragEvent, type: "customers" | "orders") => {
    e.preventDefault();
    if (type === "customers") setCustDragOver(false);
    else setOrdDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (file.name.endsWith(".csv")) {
        handleFileChange(file, type);
      } else {
        const state = {
          file: null,
          isValid: false,
          columns: [],
          missingColumns: [],
          errorMessage: "Invalid file type. Please upload a CSV file."
        };
        if (type === "customers") setCustomersFile(state);
        else setOrdersFile(state);
      }
    }
  };

  const handleIngest = async () => {
    if (!customersFile.file || !ordersFile.file) return;

    setLoading(true);
    setGeneralError("");
    setSuccessResult(null);

    const formData = new FormData();
    formData.append("customers", customersFile.file);
    formData.append("orders", ordersFile.file);

    try {
      const response = await fetch("/api/ingest", {
        method: "POST",
        body: formData
      });

      const data = await response.json();

      if (data.success) {
        setSuccessResult(data);
        onUploadSuccess();
        // Clear files
        setCustomersFile({ file: null, isValid: false, columns: [], missingColumns: [], errorMessage: "" });
        setOrdersFile({ file: null, isValid: false, columns: [], missingColumns: [], errorMessage: "" });
      } else {
        setGeneralError(data.error || "Failed to ingest files. Please verify content formats.");
      }
    } catch (err) {
      console.error(err);
      setGeneralError("Network error occurred during CSV ingestion.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      
      {/* Intro Description */}
      <div className="glass" style={{ padding: "24px", borderLeft: "4px solid var(--primary)" }}>
        <h3 style={{ fontSize: "1.2rem", marginBottom: "8px" }}>Ingest D2C Customer & Order Datasets</h3>
        <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", marginBottom: "16px" }}>
          Uploading new customers and orders CSV files will clear the current SQLite database,
          verify required schemas, and dynamically calculate shopper metrics, RFM score quintiles, and cohort segments.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
          <a
            href="/api/ingest/download?type=customers"
            className={`${styles.btn} ${styles.btnSecondary}`}
            style={{ fontSize: "0.8rem", padding: "8px 12px" }}
            download
          >
            📥 Download Sample Customers CSV (1,000 rows)
          </a>
          <a
            href="/api/ingest/download?type=orders"
            className={`${styles.btn} ${styles.btnSecondary}`}
            style={{ fontSize: "0.8rem", padding: "8px 12px" }}
            download
          >
            📥 Download Sample Orders CSV (5,000 rows)
          </a>
        </div>
      </div>

      {/* Grid of Drag and Drop Zones */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "24px" }}>
        
        {/* Customers Uploader */}
        <div 
          className="glass"
          onDragOver={(e) => handleDragOver(e, "customers")}
          onDragLeave={() => handleDragLeave("customers")}
          onDrop={(e) => handleDrop(e, "customers")}
          style={{
            padding: "24px",
            border: custDragOver ? "2px dashed var(--primary)" : "1px solid var(--border-light)",
            backgroundColor: custDragOver ? "rgba(139, 92, 246, 0.04)" : "var(--bg-surface)",
            transition: "all 0.3s ease",
            borderRadius: "12px"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <h4 style={{ fontSize: "1rem", color: "#fff" }}>1. customers.csv</h4>
            <span className={styles.badge} style={{ background: "rgba(139,92,246,0.1)", color: "var(--primary-hover)" }}>Required</span>
          </div>

          <div 
            onClick={() => customersInputRef.current?.click()}
            style={{
              height: "140px",
              border: "1px dashed var(--border-light)",
              borderRadius: "8px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              backgroundColor: "rgba(255,255,255,0.01)",
              marginBottom: "16px",
              textAlign: "center",
              padding: "16px"
            }}
          >
            <span style={{ display: "flex", justifyContent: "center", marginBottom: "8px", color: "var(--secondary)" }}><Users size={32} /></span>
            <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              {customersFile.file ? customersFile.file.name : "Drag & Drop Customers CSV here"}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>
              {customersFile.file ? `${(customersFile.file.size / 1024).toFixed(1)} KB` : "or click to browse local files"}
            </span>
            <input 
              type="file" 
              ref={customersInputRef} 
              style={{ display: "none" }} 
              accept=".csv"
              onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0], "customers")}
            />
          </div>

          {/* Verification Checklist */}
          <div>
            <h5 style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--text-dimmed)", marginBottom: "8px", letterSpacing: "0.05em" }}>
              Required Columns Check
            </h5>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
              {requiredCustColumns.map((col) => {
                const present = customersFile.columns.includes(col);
                return (
                  <div key={col} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem" }}>
                    <span style={{ display: "flex", alignItems: "center" }}>
                      {customersFile.file ? (
                        present ? <CheckCircle size={12} style={{ color: "var(--success)" }} /> : <XCircle size={12} style={{ color: "var(--danger)" }} />
                      ) : (
                        <span style={{ width: "12px", height: "12px", borderRadius: "50%", border: "1px solid var(--border-light)", display: "inline-block" }} />
                      )}
                    </span>
                    <span style={{ color: customersFile.file && !present ? "var(--danger)" : "var(--text-muted)" }}>{col}</span>
                  </div>
                );
              })}
            </div>
            {customersFile.errorMessage && (
              <div style={{ color: "var(--danger)", fontSize: "0.8rem", marginTop: "12px", padding: "8px", background: "rgba(239,68,68,0.05)", borderRadius: "4px", border: "1px solid rgba(239,68,68,0.1)", display: "flex", alignItems: "center", gap: "4px" }}>
                <AlertCircle size={14} /> {customersFile.errorMessage}
              </div>
            )}
          </div>
        </div>

        {/* Orders Uploader */}
        <div 
          className="glass"
          onDragOver={(e) => handleDragOver(e, "orders")}
          onDragLeave={() => handleDragLeave("orders")}
          onDrop={(e) => handleDrop(e, "orders")}
          style={{
            padding: "24px",
            border: ordDragOver ? "2px dashed var(--secondary)" : "1px solid var(--border-light)",
            backgroundColor: ordDragOver ? "rgba(6, 182, 212, 0.04)" : "var(--bg-surface)",
            transition: "all 0.3s ease",
            borderRadius: "12px"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <h4 style={{ fontSize: "1rem", color: "#fff" }}>2. orders.csv</h4>
            <span className={styles.badge} style={{ background: "rgba(6,182,212,0.1)", color: "var(--secondary)" }}>Required</span>
          </div>

          <div 
            onClick={() => ordersInputRef.current?.click()}
            style={{
              height: "140px",
              border: "1px dashed var(--border-light)",
              borderRadius: "8px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              backgroundColor: "rgba(255,255,255,0.01)",
              marginBottom: "16px",
              textAlign: "center",
              padding: "16px"
            }}
          >
            <span style={{ display: "flex", justifyContent: "center", marginBottom: "8px", color: "var(--primary-hover)" }}><Package size={32} /></span>
            <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>
              {ordersFile.file ? ordersFile.file.name : "Drag & Drop Orders CSV here"}
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>
              {ordersFile.file ? `${(ordersFile.file.size / 1024).toFixed(1)} KB` : "or click to browse local files"}
            </span>
            <input 
              type="file" 
              ref={ordersInputRef} 
              style={{ display: "none" }} 
              accept=".csv"
              onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0], "orders")}
            />
          </div>

          {/* Verification Checklist */}
          <div>
            <h5 style={{ fontSize: "0.8rem", textTransform: "uppercase", color: "var(--text-dimmed)", marginBottom: "8px", letterSpacing: "0.05em" }}>
              Required Columns Check
            </h5>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
              {requiredOrdColumns.map((col) => {
                const present = ordersFile.columns.includes(col);
                return (
                  <div key={col} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.8rem" }}>
                    <span style={{ display: "flex", alignItems: "center" }}>
                      {ordersFile.file ? (
                        present ? <CheckCircle size={12} style={{ color: "var(--success)" }} /> : <XCircle size={12} style={{ color: "var(--danger)" }} />
                      ) : (
                        <span style={{ width: "12px", height: "12px", borderRadius: "50%", border: "1px solid var(--border-light)", display: "inline-block" }} />
                      )}
                    </span>
                    <span style={{ color: ordersFile.file && !present ? "var(--danger)" : "var(--text-muted)" }}>{col}</span>
                  </div>
                );
              })}
            </div>
            {ordersFile.errorMessage && (
              <div style={{ color: "var(--danger)", fontSize: "0.8rem", marginTop: "12px", padding: "8px", background: "rgba(239,68,68,0.05)", borderRadius: "4px", border: "1px solid rgba(239,68,68,0.1)", display: "flex", alignItems: "center", gap: "4px" }}>
                <AlertCircle size={14} /> {ordersFile.errorMessage}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Upload button or validation alert */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", marginTop: "12px" }}>
        <button
          onClick={handleIngest}
          disabled={!customersFile.isValid || !ordersFile.isValid || loading}
          className={styles.btnPrimary}
          style={{
            padding: "14px 28px",
            fontSize: "1rem",
            borderRadius: "10px",
            fontWeight: 700,
            cursor: (!customersFile.isValid || !ordersFile.isValid || loading) ? "not-allowed" : "pointer",
            opacity: (!customersFile.isValid || !ordersFile.isValid || loading) ? 0.5 : 1,
            width: "100%",
            maxWidth: "400px",
            boxShadow: (!customersFile.isValid || !ordersFile.isValid || loading) ? "none" : "0 4px 20px var(--primary-glow)",
            transition: "all 0.2s ease"
          }}
        >
          {loading ? (
            <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className={styles.shimmerBg} style={{ width: "16px", height: "16px", borderRadius: "50%" }}></span>
              Ingesting & Scoring Shoppers...
            </span>
          ) : (
            "🚀 Upload & Recompute Shopper CRM Data"
          )}
        </button>
        
        {!customersFile.file || !ordersFile.file ? (
          <span style={{ fontSize: "0.8rem", color: "var(--text-dimmed)" }}>
            Please select both CSV files to unlock the uploader.
          </span>
        ) : (!customersFile.isValid || !ordersFile.isValid) ? (
          <span style={{ fontSize: "0.8rem", color: "var(--danger)" }}>
            Please resolve column verification issues.
          </span>
        ) : null}
      </div>

      {/* Success Ingestion Results Dashboard */}
      {successResult && (
        <div className="glass" style={{ padding: "24px", marginTop: "12px", borderLeft: "4px solid var(--success)", animation: "scaleUp 0.3s ease" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
            <span style={{ fontSize: "1.5rem" }}>🎉</span>
            <h4 style={{ fontSize: "1.1rem", color: "#fff", margin: 0 }}>CRM Data Ingestion Complete!</h4>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "16px", marginBottom: "20px" }}>
            <div style={{ padding: "12px", background: "rgba(16, 185, 129, 0.04)", borderRadius: "8px", border: "1px solid rgba(16, 185, 129, 0.15)" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "4px" }}>Shoppers Imported</div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--success)" }}>{successResult.customersImported}</div>
            </div>

            <div style={{ padding: "12px", background: "rgba(6, 182, 212, 0.04)", borderRadius: "8px", border: "1px solid rgba(6, 182, 212, 0.15)" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "4px" }}>Orders Ingested</div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "var(--secondary)" }}>{successResult.ordersImported}</div>
            </div>

            <div style={{ padding: "12px", background: "rgba(239, 68, 68, 0.04)", borderRadius: "8px", border: "1px solid rgba(239, 68, 68, 0.15)" }}>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "4px" }}>Failed Records</div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, color: successResult.failedRecords > 0 ? "var(--danger)" : "var(--text-dimmed)" }}>
                {successResult.failedRecords}
              </div>
            </div>
          </div>

          <div style={{ background: "rgba(0,0,0,0.2)", padding: "12px", borderRadius: "6px", fontSize: "0.85rem", color: "var(--text-muted)", border: "1px solid var(--border-light)" }}>
            <strong>Analytics Update:</strong> Shopper metrics, RFM score quintiles (1-5), preferred purchase categories, and demographic cohort segments (Champion, Loyal Customer, VIP Customer, At Risk, Dormant, New Customer) have been compiled successfully inside SQLite database.
          </div>
        </div>
      )}

      {/* General error message */}
      {generalError && (
        <div className="glass" style={{ padding: "16px", borderLeft: "4px solid var(--danger)", color: "#f87171", fontSize: "0.9rem", display: "flex", alignItems: "center", gap: "6px" }}>
          <AlertCircle size={16} /> <strong>Ingestion Error:</strong> {generalError}
        </div>
      )}

    </div>
  );
}
