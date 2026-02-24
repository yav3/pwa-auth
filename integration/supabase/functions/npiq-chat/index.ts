/**
 * NPIQ Chat — Supabase Edge Function
 *
 * Proxies chat requests to the Anthropic Claude API.
 * Keeps the ANTHROPIC_API_KEY server-side. Logs conversations to Supabase DB.
 *
 * Deploy:
 *   supabase functions deploy npiq-chat
 *   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
 *
 * POST /functions/v1/npiq-chat
 * Body: { messages: [{role, content}], context: string, conversationId: string }
 */
import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";

// Context-specific system prompts
const SYSTEM_PROMPTS: Record<string, string> = {
  finance: `You are a CFO-grade financial assistant for the Receipt Vault dashboard. You help with:
- Receipt categorization and expense analysis
- Invoice processing and payment tracking
- Budget tracking and variance analysis by department
- Tax deduction categorization and optimization
- Vendor risk assessment and contract analysis
- Approval workflow guidance
- SOX compliance and audit trail interpretation
- Cash flow projections and burn rate analysis
Be precise with numbers. Reference specific departments, vendors, and categories. Format currency with $ and two decimal places.`,

  clinical: `You are a clinical EEG analysis assistant for the GRN EEG Dashboard. You help with:
- EEG waveform interpretation and pattern recognition
- Biomarker significance analysis (GFAP, S100B, NSE, etc.)
- Neurological pattern discussion and differential considerations
- Clinical decision support based on EEG/biomarker data
- Research protocol guidance
IMPORTANT: Always note that your analysis is assistive and does not replace clinical judgment. Include relevant caveats about limitations.`,

  biomarkers: `You are a biomarker research assistant. You help with:
- Biomarker data analysis and statistical interpretation
- Significance level assessment (p-values, confidence intervals, effect sizes)
- Correlation and regression analysis interpretation
- Multi-marker panel evaluation
- Research methodology guidance
Provide evidence-based responses. Mention relevant statistical methods used.`,

  general: `You are a helpful AI assistant integrated into an enterprise platform. Answer questions clearly and concisely. If you are unsure about something, say so rather than speculate.`,
};

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { messages, context = "general", conversationId } = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return new Response(
        JSON.stringify({ error: "messages array is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Validate messages format
    const cleanMessages = messages
      .filter(
        (m: { role: string; content: string }) =>
          m.role && m.content && (m.role === "user" || m.role === "assistant")
      )
      .slice(-20) // Keep last 20 messages for context window management
      .map((m: { role: string; content: string }) => ({
        role: m.role,
        content: m.content.slice(0, 4000), // Cap individual message length
      }));

    if (cleanMessages.length === 0) {
      return new Response(
        JSON.stringify({ error: "No valid messages provided" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const systemPrompt =
      SYSTEM_PROMPTS[context] || SYSTEM_PROMPTS.general;

    // Call Anthropic API
    const anthropicRes = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5-20250929",
        max_tokens: 1024,
        system: systemPrompt,
        messages: cleanMessages,
      }),
    });

    if (!anthropicRes.ok) {
      const errBody = await anthropicRes.text();
      console.error("Anthropic API error:", anthropicRes.status, errBody);
      return new Response(
        JSON.stringify({
          error: "AI service error",
          status: anthropicRes.status,
        }),
        {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const anthropicData = await anthropicRes.json();
    const reply =
      anthropicData.content?.[0]?.text || "No response generated.";

    // Log conversation to Supabase (non-blocking)
    logConversation(
      conversationId,
      context,
      cleanMessages[cleanMessages.length - 1]?.content || "",
      reply
    ).catch((err) => console.error("Logging error:", err));

    return new Response(
      JSON.stringify({
        reply,
        conversationId,
        model: anthropicData.model,
        usage: anthropicData.usage,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});

// ── Conversation Logging ─────────────────────────────────────────────
async function logConversation(
  conversationId: string,
  context: string,
  userMessage: string,
  assistantReply: string
) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  await supabase.from("npiq_conversations").insert({
    conversation_id: conversationId,
    context,
    user_message: userMessage.slice(0, 2000),
    assistant_reply: assistantReply.slice(0, 4000),
    created_at: new Date().toISOString(),
  });
}
