/**
 * NPIQ Chat Widget — Embeddable vanilla JS widget
 * Drop a single <script> tag into any page to get a floating AI chat button.
 *
 * Usage:
 *   <script src="npiq-chat-widget.js"
 *     data-supabase-url="https://YOUR_PROJECT.supabase.co"
 *     data-supabase-anon-key="YOUR_ANON_KEY"
 *     data-context="finance"
 *     data-position="bottom-right"
 *     data-theme="light">
 *   </script>
 *
 * Contexts: "finance" | "clinical" | "biomarkers" | "general"
 * Positions: "bottom-right" | "bottom-left" | "top-right" | "top-left"
 * Themes: "light" | "dark" | "auto"
 */
(function () {
  "use strict";

  // ── Config from script tag attributes ──────────────────────────────
  const scriptTag = document.currentScript;
  const CONFIG = {
    supabaseUrl: scriptTag?.getAttribute("data-supabase-url") || "",
    supabaseAnonKey: scriptTag?.getAttribute("data-supabase-anon-key") || "",
    context: scriptTag?.getAttribute("data-context") || "general",
    position: scriptTag?.getAttribute("data-position") || "bottom-right",
    theme: scriptTag?.getAttribute("data-theme") || "light",
    title: scriptTag?.getAttribute("data-title") || "NPIQ Assistant",
    placeholder:
      scriptTag?.getAttribute("data-placeholder") ||
      "Ask me anything about your data...",
    greeting:
      scriptTag?.getAttribute("data-greeting") ||
      "Hello! I'm your NPIQ assistant. How can I help you today?",
    maxHistory: parseInt(scriptTag?.getAttribute("data-max-history") || "50"),
    mock: scriptTag?.getAttribute("data-mock") === "true",
  };

  // ── System prompts per context ─────────────────────────────────────
  const SYSTEM_PROMPTS = {
    finance:
      "You are a CFO-grade financial assistant for the Receipt Vault dashboard. You help with receipt categorization, invoice analysis, budget tracking, department spending, tax deductions, vendor risk, approval workflows, and SOX compliance. Be precise with numbers. Reference specific departments, vendors, and categories when possible.",
    clinical:
      "You are a clinical EEG analysis assistant for the GRN EEG Dashboard. You help interpret EEG findings, explain biomarker significance, discuss neurological patterns, and support clinical decision-making. Always note that your analysis is assistive and does not replace clinical judgment.",
    biomarkers:
      "You are a biomarker research assistant. You help analyze biomarker data, explain significance levels, discuss correlations, and support research workflows. Provide evidence-based responses with appropriate citations when possible.",
    general:
      "You are a helpful AI assistant integrated into an enterprise platform. Answer questions clearly and concisely. If you are unsure about something, say so.",
  };

  // ── Styles ─────────────────────────────────────────────────────────
  const COLORS = {
    light: {
      bg: "#ffffff",
      surface: "#f7f5f2",
      text: "#1a1a1a",
      textSecondary: "#666666",
      border: "#e0dcd7",
      primary: "#2563eb",
      primaryHover: "#1d4ed8",
      userBubble: "#2563eb",
      userText: "#ffffff",
      aiBubble: "#f0ede9",
      aiText: "#1a1a1a",
      inputBg: "#ffffff",
      shadow: "rgba(0,0,0,0.12)",
    },
    dark: {
      bg: "#1e1e2e",
      surface: "#2a2a3e",
      text: "#e0e0e0",
      textSecondary: "#999999",
      border: "#3a3a4e",
      primary: "#3b82f6",
      primaryHover: "#60a5fa",
      userBubble: "#3b82f6",
      userText: "#ffffff",
      aiBubble: "#2a2a3e",
      aiText: "#e0e0e0",
      inputBg: "#1e1e2e",
      shadow: "rgba(0,0,0,0.3)",
    },
  };

  function getThemeColors() {
    if (CONFIG.theme === "auto") {
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;
      return prefersDark ? COLORS.dark : COLORS.light;
    }
    return COLORS[CONFIG.theme] || COLORS.light;
  }

  // ── Position offsets ───────────────────────────────────────────────
  function getPositionStyles(pos) {
    const map = {
      "bottom-right": { bottom: "24px", right: "24px" },
      "bottom-left": { bottom: "24px", left: "24px" },
      "top-right": { top: "24px", right: "24px" },
      "top-left": { top: "24px", left: "24px" },
    };
    return map[pos] || map["bottom-right"];
  }

  function getPanelOrigin(pos) {
    if (pos.startsWith("bottom")) return "bottom";
    return "top";
  }

  // ── State ──────────────────────────────────────────────────────────
  let isOpen = false;
  let isLoading = false;
  let messages = [];
  let conversationId = generateId();

  function generateId() {
    return "conv_" + Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  }

  // ── DOM Creation ───────────────────────────────────────────────────
  function createWidget() {
    const c = getThemeColors();
    const pos = getPositionStyles(CONFIG.position);
    const origin = getPanelOrigin(CONFIG.position);

    // Container
    const container = document.createElement("div");
    container.id = "npiq-chat-widget";
    container.style.cssText = `
      position: fixed; z-index: 999999; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      ${Object.entries(pos)
        .map(([k, v]) => `${k}:${v}`)
        .join(";")}
    `;

    // FAB button
    const fab = document.createElement("button");
    fab.id = "npiq-fab";
    fab.setAttribute("aria-label", "Open chat");
    fab.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
      </svg>
    `;
    fab.style.cssText = `
      width: 56px; height: 56px; border-radius: 50%; border: none; cursor: pointer;
      background: ${c.primary}; color: #fff; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 14px ${c.shadow}; transition: transform 0.2s, background 0.2s;
    `;
    fab.addEventListener("mouseenter", () => {
      fab.style.transform = "scale(1.08)";
      fab.style.background = c.primaryHover;
    });
    fab.addEventListener("mouseleave", () => {
      fab.style.transform = "scale(1)";
      fab.style.background = c.primary;
    });
    fab.addEventListener("click", toggleChat);

    // Chat panel
    const panel = document.createElement("div");
    panel.id = "npiq-panel";
    panel.style.cssText = `
      position: absolute; ${origin}: 72px; ${pos.right ? "right" : "left"}: 0;
      width: 380px; max-height: 520px; border-radius: 16px; overflow: hidden;
      background: ${c.bg}; border: 1px solid ${c.border};
      box-shadow: 0 8px 32px ${c.shadow};
      display: none; flex-direction: column;
      transform: scale(0.9) translateY(${origin === "bottom" ? "10px" : "-10px"});
      opacity: 0; transition: transform 0.25s ease, opacity 0.25s ease;
    `;

    // Header
    const header = document.createElement("div");
    header.style.cssText = `
      padding: 16px 20px; background: ${c.primary}; color: #fff;
      display: flex; align-items: center; justify-content: space-between;
    `;
    header.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
        <span style="font-weight:600;font-size:15px;">${CONFIG.title}</span>
      </div>
      <button id="npiq-close" style="background:none;border:none;color:#fff;cursor:pointer;padding:4px;display:flex;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    `;

    // Messages area
    const messagesArea = document.createElement("div");
    messagesArea.id = "npiq-messages";
    messagesArea.style.cssText = `
      flex: 1; overflow-y: auto; padding: 16px 20px; min-height: 300px; max-height: 380px;
      background: ${c.surface};
    `;

    // Input area
    const inputArea = document.createElement("div");
    inputArea.style.cssText = `
      padding: 12px 16px; border-top: 1px solid ${c.border}; background: ${c.bg};
      display: flex; gap: 8px; align-items: flex-end;
    `;

    const textarea = document.createElement("textarea");
    textarea.id = "npiq-input";
    textarea.placeholder = CONFIG.placeholder;
    textarea.rows = 1;
    textarea.style.cssText = `
      flex: 1; resize: none; border: 1px solid ${c.border}; border-radius: 10px;
      padding: 10px 14px; font-size: 14px; font-family: inherit; outline: none;
      background: ${c.inputBg}; color: ${c.text}; max-height: 100px; line-height: 1.4;
      transition: border-color 0.2s;
    `;
    textarea.addEventListener("focus", () => {
      textarea.style.borderColor = c.primary;
    });
    textarea.addEventListener("blur", () => {
      textarea.style.borderColor = c.border;
    });
    textarea.addEventListener("input", autoResize);
    textarea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    const sendBtn = document.createElement("button");
    sendBtn.id = "npiq-send";
    sendBtn.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
      </svg>
    `;
    sendBtn.style.cssText = `
      width: 38px; height: 38px; border-radius: 10px; border: none; cursor: pointer;
      background: ${c.primary}; color: #fff; display: flex; align-items: center; justify-content: center;
      transition: background 0.2s, transform 0.15s; flex-shrink: 0;
    `;
    sendBtn.addEventListener("click", sendMessage);
    sendBtn.addEventListener("mouseenter", () => {
      sendBtn.style.background = c.primaryHover;
    });
    sendBtn.addEventListener("mouseleave", () => {
      sendBtn.style.background = c.primary;
    });

    inputArea.appendChild(textarea);
    inputArea.appendChild(sendBtn);

    panel.appendChild(header);
    panel.appendChild(messagesArea);
    panel.appendChild(inputArea);

    container.appendChild(panel);
    container.appendChild(fab);

    document.body.appendChild(container);

    // Close button
    document
      .getElementById("npiq-close")
      .addEventListener("click", toggleChat);

    // Add greeting
    addMessage("assistant", CONFIG.greeting);
    renderMessages();
  }

  function autoResize() {
    const ta = document.getElementById("npiq-input");
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 100) + "px";
  }

  function toggleChat() {
    const panel = document.getElementById("npiq-panel");
    const fab = document.getElementById("npiq-fab");
    isOpen = !isOpen;

    if (isOpen) {
      panel.style.display = "flex";
      requestAnimationFrame(() => {
        panel.style.transform = "scale(1) translateY(0)";
        panel.style.opacity = "1";
      });
      fab.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      `;
      document.getElementById("npiq-input")?.focus();
    } else {
      panel.style.transform = `scale(0.9) translateY(10px)`;
      panel.style.opacity = "0";
      setTimeout(() => {
        panel.style.display = "none";
      }, 250);
      fab.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
        </svg>
      `;
    }
  }

  // ── Messages ───────────────────────────────────────────────────────
  function addMessage(role, content) {
    messages.push({
      role,
      content,
      timestamp: new Date().toISOString(),
    });
    if (messages.length > CONFIG.maxHistory) {
      messages = messages.slice(-CONFIG.maxHistory);
    }
  }

  function renderMessages() {
    const c = getThemeColors();
    const area = document.getElementById("npiq-messages");
    if (!area) return;

    area.innerHTML = messages
      .map((m) => {
        const isUser = m.role === "user";
        return `
        <div style="display:flex;justify-content:${isUser ? "flex-end" : "flex-start"};margin-bottom:12px;">
          <div style="
            max-width: 80%; padding: 10px 14px; border-radius: 14px; font-size: 14px; line-height: 1.5;
            ${
              isUser
                ? `background:${c.userBubble};color:${c.userText};border-bottom-right-radius:4px;`
                : `background:${c.aiBubble};color:${c.aiText};border-bottom-left-radius:4px;`
            }
            word-wrap: break-word;
          ">${escapeHtml(m.content)}</div>
        </div>
      `;
      })
      .join("");

    if (isLoading) {
      area.innerHTML += `
        <div style="display:flex;justify-content:flex-start;margin-bottom:12px;">
          <div style="background:${c.aiBubble};color:${c.aiText};padding:10px 18px;border-radius:14px;border-bottom-left-radius:4px;font-size:14px;">
            <span class="npiq-typing">
              <span style="animation:npiqDot 1.4s infinite both;animation-delay:0s;">.</span>
              <span style="animation:npiqDot 1.4s infinite both;animation-delay:0.2s;">.</span>
              <span style="animation:npiqDot 1.4s infinite both;animation-delay:0.4s;">.</span>
            </span>
          </div>
        </div>
      `;
    }

    area.scrollTop = area.scrollHeight;
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // ── Typing animation CSS ──────────────────────────────────────────
  function injectAnimationCSS() {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes npiqDot {
        0%, 80%, 100% { opacity: 0.2; }
        40% { opacity: 1; }
      }
      #npiq-chat-widget * { box-sizing: border-box; }
      #npiq-input::-webkit-scrollbar { width: 4px; }
      #npiq-input::-webkit-scrollbar-thumb { background: #ccc; border-radius: 4px; }
      #npiq-messages::-webkit-scrollbar { width: 5px; }
      #npiq-messages::-webkit-scrollbar-thumb { background: #ccc; border-radius: 4px; }
    `;
    document.head.appendChild(style);
  }

  // ── API Call ───────────────────────────────────────────────────────
  async function sendMessage() {
    const input = document.getElementById("npiq-input");
    const text = input.value.trim();
    if (!text || isLoading) return;

    input.value = "";
    input.style.height = "auto";
    addMessage("user", text);
    renderMessages();

    isLoading = true;
    renderMessages();

    try {
      const reply = CONFIG.mock
        ? await mockResponse(text)
        : await callEdgeFunction(text);

      addMessage("assistant", reply);
    } catch (err) {
      addMessage(
        "assistant",
        "Sorry, I encountered an error. Please try again."
      );
      console.error("[NPIQ Widget] Error:", err);
    } finally {
      isLoading = false;
      renderMessages();
    }
  }

  async function callEdgeFunction(userMessage) {
    const history = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    const res = await fetch(
      `${CONFIG.supabaseUrl}/functions/v1/npiq-chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${CONFIG.supabaseAnonKey}`,
          apikey: CONFIG.supabaseAnonKey,
        },
        body: JSON.stringify({
          messages: history,
          context: CONFIG.context,
          conversationId,
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Edge Function error ${res.status}: ${errText}`);
    }

    const data = await res.json();
    return data.reply || data.content || "No response received.";
  }

  // ── Mock mode ──────────────────────────────────────────────────────
  async function mockResponse(userMessage) {
    await new Promise((r) => setTimeout(r, 800 + Math.random() * 700));

    const lower = userMessage.toLowerCase();
    const contextResponses = {
      finance: {
        patterns: [
          {
            match: ["budget", "spend", "expense"],
            reply:
              "Based on the current data, your total expenses across all departments are $247,500. Engineering leads at $82,000 (33%), followed by Marketing at $45,200 (18%). You're tracking 4.2% under budget overall, but Marketing is 8% over their allocated budget for Q1. Want me to break down any specific department?",
          },
          {
            match: ["receipt", "invoice"],
            reply:
              "You have 60 receipts and 8 invoices in the system. 12 receipts are pending approval (>$500 threshold). Top vendors by volume: Amazon Business ($34,200), WeWork ($28,800), and Adobe ($12,400). Would you like me to analyze any category or vendor in detail?",
          },
          {
            match: ["tax", "deduction"],
            reply:
              "Your estimated tax deductions total $89,340. Breakdown: Office Supplies (100% deductible): $23,400, Travel (75%): $18,900, Software (100%): $31,200, Meals (50%): $8,400, Equipment (100%): $7,440. I recommend reviewing the Travel category — several entries may qualify for higher deduction rates under the 2024 guidelines.",
          },
          {
            match: ["approve", "approval", "pending"],
            reply:
              "There are 12 items pending approval. 3 are flagged as urgent (over $2,000): a $4,500 server purchase from Dell, a $3,200 conference sponsorship, and a $2,800 software license renewal. The average approval turnaround is 2.3 business days. Shall I prioritize these by urgency or amount?",
          },
        ],
        default:
          "I can help with financial analysis, receipt categorization, budget tracking, vendor risk assessment, tax deductions, and approval workflows. What specific area would you like to explore?",
      },
      clinical: {
        patterns: [
          {
            match: ["eeg", "pattern", "wave"],
            reply:
              "The EEG analysis shows predominant alpha activity (8-12 Hz) in posterior regions with normal reactivity. There are intermittent theta bursts in the temporal regions that may warrant further monitoring. Note: This is an assistive analysis and should be reviewed by a qualified neurologist.",
          },
          {
            match: ["biomarker", "marker"],
            reply:
              "Current biomarker panel shows: GFAP levels elevated at 2.3x baseline, S100B within normal range, and NSE slightly elevated. The GFAP elevation may indicate astrocytic activation. Recommend follow-up testing in 48-72 hours to track trajectory.",
          },
        ],
        default:
          "I can assist with EEG interpretation, biomarker analysis, and clinical pattern recognition. Please describe the specific finding or data you'd like me to analyze. Note: All analyses are assistive and do not replace clinical judgment.",
      },
      biomarkers: {
        patterns: [
          {
            match: ["correlation", "significance"],
            reply:
              "The correlation analysis shows a strong positive relationship (r=0.78, p<0.001) between markers A and B. After Bonferroni correction for multiple comparisons, this remains significant. The effect size (Cohen's d=1.2) suggests a large practical significance. Shall I run additional statistical tests?",
          },
        ],
        default:
          "I can help analyze biomarker data, explain significance levels, run correlation analyses, and support your research workflow. What specific dataset or finding would you like to explore?",
      },
      general: {
        patterns: [],
        default:
          "I'm your NPIQ assistant. I can help with data analysis, answer questions about the platform, and support your workflow. What would you like to know?",
      },
    };

    const ctx = contextResponses[CONFIG.context] || contextResponses.general;

    for (const p of ctx.patterns) {
      if (p.match.some((m) => lower.includes(m))) {
        return p.reply;
      }
    }

    return ctx.default;
  }

  // ── Public API ─────────────────────────────────────────────────────
  window.NPIQChat = {
    open: () => {
      if (!isOpen) toggleChat();
    },
    close: () => {
      if (isOpen) toggleChat();
    },
    toggle: toggleChat,
    sendMessage: (text) => {
      const input = document.getElementById("npiq-input");
      if (input) {
        input.value = text;
        sendMessage();
      }
    },
    setContext: (ctx) => {
      CONFIG.context = ctx;
    },
    getMessages: () => [...messages],
    clearMessages: () => {
      messages = [];
      conversationId = generateId();
      addMessage("assistant", CONFIG.greeting);
      renderMessages();
    },
    destroy: () => {
      const el = document.getElementById("npiq-chat-widget");
      if (el) el.remove();
    },
  };

  // ── Init ───────────────────────────────────────────────────────────
  function init() {
    injectAnimationCSS();
    createWidget();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
