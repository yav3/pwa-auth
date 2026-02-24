/**
 * ═══════════════════════════════════════════════════════════════
 * NPIQ Chat — Hans Cockpit Integration
 * ═══════════════════════════════════════════════════════════════
 *
 * Integration for the Hans Cockpit React application.
 *
 * SETUP:
 *   1. Copy NPIQChat.jsx into your src/components/ directory
 *   2. Add env vars to .env:
 *        VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
 *        VITE_SUPABASE_ANON_KEY=your_anon_key
 *   3. Import and use one of the three integration patterns below
 *
 * This file shows three integration patterns:
 *   A. Floating widget (global, always available)
 *   B. Sidebar panel (in a layout panel)
 *   C. Dashboard tab (full content area)
 */

import React, { useState } from "react";
import {
  NPIQChatWidget,
  NPIQChatPanel,
  NPIQChatTab,
} from "../components/NPIQChat";

// ═══════════════════════════════════════════════════════════════
// PATTERN A: Global Floating Widget
// Add to your App.jsx or root layout component.
// Always visible, doesn't interfere with existing UI.
// ═══════════════════════════════════════════════════════════════

export function AppWithChat({ children }) {
  return (
    <>
      {children}

      {/* Floating AI assistant — available on every page */}
      <NPIQChatWidget
        context="finance"
        position="bottom-right"
        greeting="Welcome to Hans Cockpit! I can help with financial analysis, receipt management, and budget tracking. What do you need?"
        placeholder="Ask about budgets, receipts, vendors..."
      />
    </>
  );
}

// ═══════════════════════════════════════════════════════════════
// PATTERN B: Sidebar Panel
// Useful when Hans Cockpit has a sidebar/drawer layout.
// Renders the chat inline within a collapsible panel.
// ═══════════════════════════════════════════════════════════════

export function CockpitWithSideChat({ children }) {
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <div style={{ display: "flex", height: "100vh" }}>
      {/* Main cockpit content */}
      <div style={{ flex: 1, overflow: "auto" }}>{children}</div>

      {/* Chat sidebar toggle */}
      <button
        onClick={() => setChatOpen((o) => !o)}
        style={{
          position: "fixed",
          right: chatOpen ? 400 : 0,
          top: "50%",
          transform: "translateY(-50%)",
          zIndex: 1000,
          width: 32,
          height: 80,
          border: "none",
          borderRadius: "8px 0 0 8px",
          background: "#2563eb",
          color: "#fff",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "right 0.3s ease",
          writingMode: "vertical-rl",
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: 1,
        }}
      >
        {chatOpen ? "CLOSE" : "AI CHAT"}
      </button>

      {/* Chat panel */}
      <div
        style={{
          width: chatOpen ? 400 : 0,
          overflow: "hidden",
          transition: "width 0.3s ease",
          borderLeft: chatOpen ? "1px solid #e0dcd7" : "none",
          flexShrink: 0,
        }}
      >
        {chatOpen && (
          <NPIQChatPanel
            context="finance"
            style={{ height: "100vh", borderRadius: 0 }}
            greeting="Hans Cockpit AI here. I can analyze your financial data, explain trends, and help with receipt categorization. What are you working on?"
          />
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// PATTERN C: Dashboard Tab
// If Hans Cockpit uses a tab layout, add AI Chat as a tab.
// Uses full content area — no floating elements.
// ═══════════════════════════════════════════════════════════════

export function CockpitDashboard() {
  const [activeTab, setActiveTab] = useState("overview");

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "receipts", label: "Receipts" },
    { id: "invoices", label: "Invoices" },
    { id: "budgets", label: "Budgets" },
    { id: "ai-chat", label: "AI Assistant" },
  ];

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Tab bar */}
      <div
        style={{
          display: "flex",
          borderBottom: "2px solid #e0dcd7",
          background: "#faf6f1",
          padding: "0 16px",
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "12px 20px",
              border: "none",
              background:
                activeTab === tab.id ? "#fff" : "transparent",
              borderBottom:
                activeTab === tab.id
                  ? "2px solid #2563eb"
                  : "2px solid transparent",
              color: activeTab === tab.id ? "#2563eb" : "#666",
              cursor: "pointer",
              fontWeight: activeTab === tab.id ? 600 : 400,
              fontSize: 14,
              marginBottom: -2,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, overflow: "hidden" }}>
        {activeTab === "overview" && (
          <div style={{ padding: 24 }}>
            <h2>Dashboard Overview</h2>
            {/* Your existing overview content */}
          </div>
        )}

        {activeTab === "receipts" && (
          <div style={{ padding: 24 }}>
            <h2>Receipts</h2>
            {/* Your existing receipts content */}
          </div>
        )}

        {activeTab === "invoices" && (
          <div style={{ padding: 24 }}>
            <h2>Invoices</h2>
            {/* Your existing invoices content */}
          </div>
        )}

        {activeTab === "budgets" && (
          <div style={{ padding: 24 }}>
            <h2>Budgets</h2>
            {/* Your existing budgets content */}
          </div>
        )}

        {activeTab === "ai-chat" && (
          <NPIQChatTab
            context="finance"
            greeting="Hans Cockpit AI is ready. I have access to your financial data context — ask me about spending patterns, budget variances, vendor analysis, or approval workflows."
            placeholder="Analyze spending, compare departments, review vendors..."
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
 * Fastest path (Pattern A):
 *
 *   // In your App.jsx or main layout:
 *   import { NPIQChatWidget } from './components/NPIQChat';
 *
 *   function App() {
 *     return (
 *       <>
 *         <YourExistingApp />
 *         <NPIQChatWidget context="finance" />
 *       </>
 *     );
 *   }
 *
 * That's it — one line of JSX gives you a floating AI chat button
 * on every page of Hans Cockpit.
 *
 * For production:
 *   1. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
 *   2. Deploy the Supabase Edge Function (see supabase/ directory)
 *   3. Run the SQL migration (see migrations/ directory)
 * ═══════════════════════════════════════════════════════════════
 */
