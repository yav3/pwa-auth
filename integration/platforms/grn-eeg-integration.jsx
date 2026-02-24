/**
 * ═══════════════════════════════════════════════════════════════
 * NPIQ Chat — GRN EEG Dashboard Integration
 * ═══════════════════════════════════════════════════════════════
 *
 * Integration for the GRN EEG Dashboard (clinical context).
 *
 * SETUP:
 *   1. Copy NPIQChat.jsx into your src/components/ directory
 *   2. Add env vars to .env:
 *        VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
 *        VITE_SUPABASE_ANON_KEY=your_anon_key
 *   3. Import and use one of the three layouts below
 *
 * Three layout options:
 *   A. Floating widget — minimal footprint, always accessible
 *   B. Inline panel — side-by-side with EEG viewer
 *   C. Dashboard tab — full-screen AI analysis view
 */

import React, { useState, useCallback } from "react";
import {
  NPIQChatWidget,
  NPIQChatPanel,
  NPIQChatTab,
} from "../components/NPIQChat";

// ═══════════════════════════════════════════════════════════════
// LAYOUT A: Floating Widget
// Minimal integration — one component, zero layout changes.
// ═══════════════════════════════════════════════════════════════

export function EEGDashboardWithWidget({ children }) {
  return (
    <>
      {children}
      <NPIQChatWidget
        context="clinical"
        position="bottom-right"
        greeting="GRN EEG AI Assistant ready. I can help interpret EEG patterns, analyze biomarker data, and support clinical decision-making. Note: All analyses are assistive and do not replace clinical judgment. How can I help?"
        placeholder="Describe EEG findings or ask about biomarkers..."
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// LAYOUT B: Split View — EEG Viewer + AI Panel
// Side-by-side with the EEG waveform viewer.
// AI panel is collapsible to maximize EEG viewing area.
// ═══════════════════════════════════════════════════════════════

export function EEGSplitView({ eegViewerContent }) {
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [selectedFindings, setSelectedFindings] = useState("");

  // Example: Send EEG findings to AI for interpretation
  const analyzeFindings = useCallback(
    (findings) => {
      setSelectedFindings(findings);
      setAiPanelOpen(true);
    },
    []
  );

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      {/* EEG Viewer — Main Area */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Toolbar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 16px",
            background: "#1a1a2e",
            borderBottom: "1px solid #2a2a4e",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span
              style={{
                color: "#60a5fa",
                fontWeight: 700,
                fontSize: 16,
              }}
            >
              GRN EEG Viewer
            </span>
            <span style={{ color: "#666", fontSize: 12 }}>
              |  AI-Assisted Analysis
            </span>
          </div>

          <button
            onClick={() => setAiPanelOpen((o) => !o)}
            style={{
              background: aiPanelOpen ? "#3b82f6" : "rgba(59,130,246,0.15)",
              color: aiPanelOpen ? "#fff" : "#3b82f6",
              border: "1px solid #3b82f6",
              borderRadius: 8,
              padding: "6px 14px",
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 500,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M8 14s1.5 2 4 2 4-2 4-2" />
              <line x1="9" y1="9" x2="9.01" y2="9" />
              <line x1="15" y1="9" x2="15.01" y2="9" />
            </svg>
            {aiPanelOpen ? "Hide AI" : "AI Assist"}
          </button>
        </div>

        {/* EEG content area */}
        <div style={{ flex: 1, overflow: "auto", background: "#0d0d1a" }}>
          {eegViewerContent || (
            <div
              style={{
                padding: 40,
                color: "#666",
                textAlign: "center",
              }}
            >
              <p>EEG Waveform Viewer Area</p>
              <p style={{ fontSize: 13, marginTop: 8 }}>
                Select a recording to begin analysis
              </p>
              <button
                onClick={() =>
                  analyzeFindings(
                    "Alpha rhythm 9Hz posterior, intermittent theta bursts temporal bilateral"
                  )
                }
                style={{
                  marginTop: 20,
                  background: "#3b82f6",
                  color: "#fff",
                  border: "none",
                  padding: "8px 16px",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                Demo: Analyze Sample Findings
              </button>
            </div>
          )}
        </div>
      </div>

      {/* AI Panel — Collapsible Right Side */}
      <div
        style={{
          width: aiPanelOpen ? 380 : 0,
          overflow: "hidden",
          transition: "width 0.3s ease",
          borderLeft: aiPanelOpen ? "1px solid #2a2a4e" : "none",
          flexShrink: 0,
        }}
      >
        {aiPanelOpen && (
          <NPIQChatPanel
            context="clinical"
            style={{
              height: "100vh",
              borderRadius: 0,
              border: "none",
            }}
            greeting={
              selectedFindings
                ? `I'm ready to help analyze these findings: "${selectedFindings}". What specific aspects would you like me to focus on? (Note: This is assistive analysis only.)`
                : "GRN EEG AI ready. Describe findings or select a region in the EEG viewer for analysis. All interpretations are assistive and require clinical verification."
            }
            placeholder="Describe EEG pattern or ask a question..."
          />
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// LAYOUT C: Dashboard Tab — Full Analysis View
// Use when GRN EEG Dashboard has a tabbed interface.
// Provides a dedicated full-width AI analysis workspace.
// ═══════════════════════════════════════════════════════════════

export function EEGDashboardTabs() {
  const [activeTab, setActiveTab] = useState("recordings");

  const tabs = [
    { id: "recordings", label: "Recordings" },
    { id: "biomarkers", label: "Biomarkers" },
    { id: "reports", label: "Reports" },
    { id: "ai-analysis", label: "AI Analysis" },
  ];

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "#0d0d1a",
        color: "#e0e0e0",
      }}
    >
      {/* Tab navigation */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid #2a2a4e",
          background: "#1a1a2e",
          padding: "0 16px",
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "14px 20px",
              border: "none",
              background: "transparent",
              borderBottom:
                activeTab === tab.id
                  ? "2px solid #3b82f6"
                  : "2px solid transparent",
              color: activeTab === tab.id ? "#3b82f6" : "#888",
              cursor: "pointer",
              fontWeight: activeTab === tab.id ? 600 : 400,
              fontSize: 14,
              marginBottom: -1,
            }}
          >
            {tab.label}
            {tab.id === "ai-analysis" && (
              <span
                style={{
                  marginLeft: 6,
                  background: "#3b82f6",
                  color: "#fff",
                  fontSize: 10,
                  padding: "2px 6px",
                  borderRadius: 4,
                  verticalAlign: "middle",
                }}
              >
                AI
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "hidden" }}>
        {activeTab === "recordings" && (
          <div style={{ padding: 24 }}>
            <h2>EEG Recordings</h2>
            <p style={{ color: "#888" }}>
              Select a recording to view waveforms
            </p>
          </div>
        )}

        {activeTab === "biomarkers" && (
          <div style={{ padding: 24 }}>
            <h2>Biomarker Panel</h2>
            <p style={{ color: "#888" }}>
              View and compare biomarker levels
            </p>
          </div>
        )}

        {activeTab === "reports" && (
          <div style={{ padding: 24 }}>
            <h2>Clinical Reports</h2>
            <p style={{ color: "#888" }}>
              Generate and review clinical reports
            </p>
          </div>
        )}

        {activeTab === "ai-analysis" && (
          <NPIQChatTab
            context="clinical"
            greeting="GRN EEG AI Analysis workspace active. I can help with:

- EEG pattern interpretation (alpha, beta, theta, delta, epileptiform)
- Biomarker correlation analysis (GFAP, S100B, NSE)
- Differential diagnosis support based on EEG/biomarker data
- Research protocol guidance

Describe your findings or paste EEG data to begin. All analyses are assistive only."
            placeholder="Describe EEG findings, biomarker values, or clinical question..."
          />
        )}
      </div>
    </div>
  );
}

/**
 * ═══════════════════════════════════════════════════════════════
 * QUICK INTEGRATION GUIDE
 * ═══════════════════════════════════════════════════════════════
 *
 * Fastest path (Layout A — floating widget):
 *
 *   import { NPIQChatWidget } from './components/NPIQChat';
 *
 *   function App() {
 *     return (
 *       <>
 *         <EEGDashboard />
 *         <NPIQChatWidget context="clinical" />
 *       </>
 *     );
 *   }
 *
 * For the split-view experience (Layout B):
 *
 *   import { EEGSplitView } from './integration/grn-eeg-integration';
 *
 *   function App() {
 *     return <EEGSplitView eegViewerContent={<MyEEGViewer />} />;
 *   }
 *
 * Production setup:
 *   1. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
 *   2. Deploy Edge Function: supabase functions deploy npiq-chat
 *   3. Set API key: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
 *   4. Run migration: see migrations/001_npiq_tables.sql
 * ═══════════════════════════════════════════════════════════════
 */
