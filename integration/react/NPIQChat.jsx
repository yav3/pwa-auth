/**
 * NPIQChat — React component for embedding NPIQ AI chat
 *
 * Usage:
 *   import { NPIQChatWidget, NPIQChatPanel, NPIQChatTab } from './NPIQChat';
 *
 *   // Floating widget (bottom-right FAB)
 *   <NPIQChatWidget context="finance" />
 *
 *   // Inline panel (renders in-place)
 *   <NPIQChatPanel context="clinical" style={{ height: 500 }} />
 *
 *   // Dashboard tab content (full-width, no chrome)
 *   <NPIQChatTab context="biomarkers" />
 */
import React, { useState, useRef, useEffect, useCallback } from "react";

// ── Config ───────────────────────────────────────────────────────────
const DEFAULT_CONFIG = {
  supabaseUrl: import.meta.env?.VITE_SUPABASE_URL || "",
  supabaseAnonKey: import.meta.env?.VITE_SUPABASE_ANON_KEY || "",
  mock: !import.meta.env?.VITE_SUPABASE_URL,
};

// ── System prompts per context ───────────────────────────────────────
const SYSTEM_PROMPTS = {
  finance:
    "You are a CFO-grade financial assistant for the Receipt Vault dashboard. Help with receipt categorization, invoice analysis, budget tracking, department spending, tax deductions, vendor risk, approval workflows, and SOX compliance.",
  clinical:
    "You are a clinical EEG analysis assistant. Help interpret EEG findings, explain biomarker significance, discuss neurological patterns, and support clinical decisions. Note that analysis is assistive and does not replace clinical judgment.",
  biomarkers:
    "You are a biomarker research assistant. Help analyze biomarker data, explain significance levels, discuss correlations, and support research workflows.",
  general:
    "You are a helpful AI assistant integrated into an enterprise platform. Answer questions clearly and concisely.",
};

// ── Styles ───────────────────────────────────────────────────────────
const theme = {
  primary: "#2563eb",
  primaryHover: "#1d4ed8",
  bg: "#ffffff",
  surface: "#f7f5f2",
  text: "#1a1a1a",
  textSecondary: "#666",
  border: "#e0dcd7",
  userBubble: "#2563eb",
  aiBubble: "#f0ede9",
  radius: "14px",
};

// ── API / Mock ───────────────────────────────────────────────────────
async function callAPI(messages, context, conversationId) {
  const config = DEFAULT_CONFIG;

  if (config.mock) {
    return mockResponse(messages[messages.length - 1]?.content || "", context);
  }

  const res = await fetch(`${config.supabaseUrl}/functions/v1/npiq-chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.supabaseAnonKey}`,
      apikey: config.supabaseAnonKey,
    },
    body: JSON.stringify({
      messages: messages.slice(-10),
      context,
      conversationId,
    }),
  });

  if (!res.ok) throw new Error(`API error: ${res.status}`);
  const data = await res.json();
  return data.reply || data.content || "No response received.";
}

async function mockResponse(text, context) {
  await new Promise((r) => setTimeout(r, 600 + Math.random() * 600));
  const lower = text.toLowerCase();

  const responses = {
    finance: [
      {
        match: ["budget", "spend"],
        reply:
          "Total expenses: $247,500 across 7 departments. Engineering leads at $82,000 (33%). You're 4.2% under budget overall, but Marketing is 8% over allocation.",
      },
      {
        match: ["receipt", "invoice"],
        reply:
          "60 receipts and 8 invoices in the system. 12 pending approval (>$500 threshold). Top vendor: Amazon Business at $34,200.",
      },
      {
        match: ["tax"],
        reply:
          "Estimated deductions total $89,340. Office Supplies: $23,400 (100%), Software: $31,200 (100%), Travel: $18,900 (75%), Meals: $8,400 (50%).",
      },
    ],
    clinical: [
      {
        match: ["eeg", "wave"],
        reply:
          "EEG shows predominant alpha activity (8-12 Hz) posteriorly with normal reactivity. Intermittent theta bursts in temporal regions warrant monitoring. This is assistive only.",
      },
    ],
    biomarkers: [
      {
        match: ["correlation"],
        reply:
          "Strong positive correlation (r=0.78, p<0.001) between markers A and B. Remains significant after Bonferroni correction. Effect size: Cohen's d=1.2.",
      },
    ],
  };

  const ctxPatterns = responses[context] || [];
  for (const p of ctxPatterns) {
    if (p.match.some((m) => lower.includes(m))) return p.reply;
  }

  const defaults = {
    finance:
      "I can help with budget analysis, receipt categorization, tax deductions, vendor risk, and approval workflows. What would you like to explore?",
    clinical:
      "I can assist with EEG interpretation and biomarker analysis. Describe the finding you'd like me to analyze.",
    biomarkers:
      "I can help analyze biomarker data and significance levels. What dataset would you like to explore?",
    general: "I'm your NPIQ assistant. How can I help?",
  };
  return defaults[context] || defaults.general;
}

// ── Chat Core Component ──────────────────────────────────────────────
function ChatCore({
  context = "general",
  greeting = "Hello! How can I help you today?",
  placeholder = "Ask me anything...",
  style = {},
  headerContent = null,
  className = "",
}) {
  const [messages, setMessages] = useState([
    { role: "assistant", content: greeting, ts: Date.now() },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const convIdRef = useRef(
    `conv_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  );

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(scrollToBottom, [messages, loading, scrollToBottom]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg = { role: "user", content: text, ts: Date.now() };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const allMsgs = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const reply = await callAPI(allMsgs, context, convIdRef.current);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: reply, ts: Date.now() },
      ]);
    } catch (err) {
      console.error("[NPIQChat]", err);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, an error occurred. Please try again.",
          ts: Date.now(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, loading, messages, context]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  const handleClear = useCallback(() => {
    setMessages([{ role: "assistant", content: greeting, ts: Date.now() }]);
    convIdRef.current = `conv_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }, [greeting]);

  return (
    <div
      className={`npiq-chat ${className}`}
      style={{
        display: "flex",
        flexDirection: "column",
        background: theme.bg,
        borderRadius: theme.radius,
        border: `1px solid ${theme.border}`,
        overflow: "hidden",
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        fontSize: "14px",
        ...style,
      }}
    >
      {/* Header */}
      {headerContent || (
        <div
          style={{
            padding: "14px 20px",
            background: theme.primary,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontWeight: 600, fontSize: 15 }}>
            NPIQ Assistant — {context}
          </span>
          <button
            onClick={handleClear}
            style={{
              background: "rgba(255,255,255,0.2)",
              border: "none",
              color: "#fff",
              padding: "4px 10px",
              borderRadius: 6,
              cursor: "pointer",
              fontSize: 12,
            }}
          >
            Clear
          </button>
        </div>
      )}

      {/* Messages */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px 20px",
          background: theme.surface,
        }}
      >
        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              justifyContent: m.role === "user" ? "flex-end" : "flex-start",
              marginBottom: 12,
            }}
          >
            <div
              style={{
                maxWidth: "80%",
                padding: "10px 14px",
                borderRadius: theme.radius,
                borderBottomRightRadius: m.role === "user" ? 4 : theme.radius,
                borderBottomLeftRadius: m.role !== "user" ? 4 : theme.radius,
                background:
                  m.role === "user" ? theme.userBubble : theme.aiBubble,
                color: m.role === "user" ? "#fff" : theme.text,
                lineHeight: 1.5,
                wordWrap: "break-word",
                whiteSpace: "pre-wrap",
              }}
            >
              {m.content}
            </div>
          </div>
        ))}

        {loading && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-start",
              marginBottom: 12,
            }}
          >
            <div
              style={{
                background: theme.aiBubble,
                padding: "10px 18px",
                borderRadius: theme.radius,
                borderBottomLeftRadius: 4,
                color: theme.textSecondary,
              }}
            >
              Thinking...
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div
        style={{
          padding: "12px 16px",
          borderTop: `1px solid ${theme.border}`,
          display: "flex",
          gap: 8,
          alignItems: "flex-end",
        }}
      >
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          style={{
            flex: 1,
            resize: "none",
            border: `1px solid ${theme.border}`,
            borderRadius: 10,
            padding: "10px 14px",
            fontSize: 14,
            fontFamily: "inherit",
            outline: "none",
            maxHeight: 100,
            lineHeight: 1.4,
          }}
        />
        <button
          onClick={handleSend}
          disabled={loading || !input.trim()}
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            border: "none",
            cursor: loading || !input.trim() ? "default" : "pointer",
            background:
              loading || !input.trim() ? theme.border : theme.primary,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// ── NPIQChatWidget — Floating FAB ────────────────────────────────────
export function NPIQChatWidget({
  context = "general",
  position = "bottom-right",
  ...props
}) {
  const [open, setOpen] = useState(false);

  const posMap = {
    "bottom-right": { bottom: 24, right: 24 },
    "bottom-left": { bottom: 24, left: 24 },
    "top-right": { top: 24, right: 24 },
    "top-left": { top: 24, left: 24 },
  };
  const pos = posMap[position] || posMap["bottom-right"];
  const isBottom = position.startsWith("bottom");

  return (
    <div
      style={{
        position: "fixed",
        zIndex: 999999,
        ...pos,
      }}
    >
      {/* Panel */}
      {open && (
        <div
          style={{
            position: "absolute",
            [isBottom ? "bottom" : "top"]: 72,
            [pos.right !== undefined ? "right" : "left"]: 0,
            width: 380,
            animation: "npiqSlideIn 0.25s ease",
          }}
        >
          <ChatCore
            context={context}
            style={{ height: 480, boxShadow: "0 8px 32px rgba(0,0,0,0.12)" }}
            headerContent={
              <div
                style={{
                  padding: "14px 20px",
                  background: theme.primary,
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 15 }}>
                  NPIQ Assistant
                </span>
                <button
                  onClick={() => setOpen(false)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#fff",
                    cursor: "pointer",
                    padding: 4,
                    display: "flex",
                  }}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            }
            {...props}
          />
        </div>
      )}

      {/* FAB */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close chat" : "Open chat"}
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          border: "none",
          cursor: "pointer",
          background: theme.primary,
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
          transition: "transform 0.2s",
        }}
      >
        {open ? (
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        ) : (
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
        )}
      </button>

      <style>{`
        @keyframes npiqSlideIn {
          from { opacity: 0; transform: scale(0.9) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}

// ── NPIQChatPanel — Inline panel ─────────────────────────────────────
export function NPIQChatPanel({ context = "general", style = {}, ...props }) {
  return (
    <ChatCore
      context={context}
      style={{ height: 500, ...style }}
      {...props}
    />
  );
}

// ── NPIQChatTab — Full-width dashboard tab ───────────────────────────
export function NPIQChatTab({ context = "general", style = {}, ...props }) {
  return (
    <ChatCore
      context={context}
      style={{
        height: "100%",
        borderRadius: 0,
        border: "none",
        ...style,
      }}
      {...props}
    />
  );
}

export default NPIQChatWidget;
