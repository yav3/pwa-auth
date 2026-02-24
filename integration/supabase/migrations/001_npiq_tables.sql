-- NPIQ Chat — Database Schema
-- Run this in your Supabase SQL editor or via `supabase db push`
--
-- Creates:
--   1. npiq_docs         — RAG knowledge base for context-aware responses
--   2. npiq_conversations — Conversation log for analytics and compliance

-- ═══════════════════════════════════════════════════════════════════
-- 1. DOCUMENTS TABLE (RAG Knowledge Base)
-- ═══════════════════════════════════════════════════════════════════
-- Store documents, policies, and reference material that the AI can
-- reference when answering questions. Supports full-text search.

CREATE TABLE IF NOT EXISTS npiq_docs (
    id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    title           TEXT NOT NULL,
    content         TEXT NOT NULL,
    context         TEXT NOT NULL DEFAULT 'general',   -- finance | clinical | biomarkers | general
    category        TEXT,                               -- e.g. 'policy', 'procedure', 'faq', 'reference'
    source          TEXT,                               -- where this doc came from
    metadata        JSONB DEFAULT '{}',                 -- flexible key-value pairs
    embedding       VECTOR(1536),                       -- for semantic search (requires pgvector)
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_npiq_docs_context ON npiq_docs(context);
CREATE INDEX IF NOT EXISTS idx_npiq_docs_category ON npiq_docs(category);
CREATE INDEX IF NOT EXISTS idx_npiq_docs_created ON npiq_docs(created_at DESC);

-- Full-text search index
CREATE INDEX IF NOT EXISTS idx_npiq_docs_fts ON npiq_docs
    USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, '')));

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_npiq_docs_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_npiq_docs_updated
    BEFORE UPDATE ON npiq_docs
    FOR EACH ROW
    EXECUTE FUNCTION update_npiq_docs_timestamp();

-- Row-level security
ALTER TABLE npiq_docs ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to read docs
CREATE POLICY "Authenticated users can read docs"
    ON npiq_docs FOR SELECT
    USING (auth.role() = 'authenticated' OR auth.role() = 'service_role');

-- Only service role can insert/update/delete docs
CREATE POLICY "Service role manages docs"
    ON npiq_docs FOR ALL
    USING (auth.role() = 'service_role');


-- ═══════════════════════════════════════════════════════════════════
-- 2. CONVERSATIONS TABLE (Analytics & Compliance Log)
-- ═══════════════════════════════════════════════════════════════════
-- Every chat exchange is logged here for analytics, debugging,
-- compliance auditing, and quality monitoring.

CREATE TABLE IF NOT EXISTS npiq_conversations (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id     TEXT NOT NULL,                   -- groups messages in one session
    context             TEXT NOT NULL DEFAULT 'general',
    user_message        TEXT NOT NULL,
    assistant_reply     TEXT NOT NULL,
    model               TEXT,                            -- which model was used
    tokens_in           INTEGER,
    tokens_out          INTEGER,
    latency_ms          INTEGER,
    user_id             UUID,                            -- optional, if auth is wired up
    metadata            JSONB DEFAULT '{}',
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_npiq_conv_conversation ON npiq_conversations(conversation_id);
CREATE INDEX IF NOT EXISTS idx_npiq_conv_context ON npiq_conversations(context);
CREATE INDEX IF NOT EXISTS idx_npiq_conv_created ON npiq_conversations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_npiq_conv_user ON npiq_conversations(user_id) WHERE user_id IS NOT NULL;

-- Row-level security
ALTER TABLE npiq_conversations ENABLE ROW LEVEL SECURITY;

-- Service role has full access (edge function uses service role key)
CREATE POLICY "Service role full access"
    ON npiq_conversations FOR ALL
    USING (auth.role() = 'service_role');

-- Authenticated users can read their own conversations
CREATE POLICY "Users read own conversations"
    ON npiq_conversations FOR SELECT
    USING (auth.uid() = user_id);


-- ═══════════════════════════════════════════════════════════════════
-- 3. ANALYTICS VIEWS
-- ═══════════════════════════════════════════════════════════════════

-- Daily conversation counts by context
CREATE OR REPLACE VIEW npiq_daily_stats AS
SELECT
    DATE(created_at) AS day,
    context,
    COUNT(*) AS message_count,
    COUNT(DISTINCT conversation_id) AS session_count,
    AVG(tokens_in + tokens_out) AS avg_tokens,
    AVG(latency_ms) AS avg_latency_ms
FROM npiq_conversations
GROUP BY DATE(created_at), context
ORDER BY day DESC;

-- Top questions (for FAQ generation)
CREATE OR REPLACE VIEW npiq_top_questions AS
SELECT
    context,
    user_message,
    COUNT(*) AS frequency,
    MIN(created_at) AS first_asked,
    MAX(created_at) AS last_asked
FROM npiq_conversations
GROUP BY context, user_message
HAVING COUNT(*) > 1
ORDER BY frequency DESC
LIMIT 100;


-- ═══════════════════════════════════════════════════════════════════
-- 4. SEED DATA (Optional sample docs)
-- ═══════════════════════════════════════════════════════════════════

INSERT INTO npiq_docs (title, content, context, category) VALUES
(
    'Expense Approval Policy',
    'All expenses over $500 require manager approval. Expenses over $2,000 require Finance Manager approval. Expenses over $5,000 require CFO approval. Emergency purchases may be retroactively approved within 48 hours with documented justification.',
    'finance',
    'policy'
),
(
    'Tax Deduction Categories',
    'Office Supplies: 100% deductible. Software & SaaS: 100% deductible. Travel: 75% deductible (domestic), 50% (international). Meals & Entertainment: 50% deductible. Equipment under $2,500: immediate deduction under de minimis safe harbor. Equipment over $2,500: capitalize and depreciate.',
    'finance',
    'reference'
),
(
    'EEG Interpretation Guidelines',
    'Normal adult EEG: posterior dominant alpha rhythm 8-13 Hz, attenuating with eye opening. Beta activity prominent frontally. Theta/delta activity in waking adults is potentially abnormal. Epileptiform discharges include spikes (<70ms), sharp waves (70-200ms), and spike-wave complexes. Always correlate with clinical presentation.',
    'clinical',
    'reference'
),
(
    'Biomarker Reference Ranges',
    'GFAP: <0.1 ng/mL (normal), 0.1-0.5 (mild elevation), >0.5 (significant). S100B: <0.1 ug/L (normal), >0.1 (elevated). NSE: <12.5 ng/mL (normal), >12.5 (elevated). Note: Values may vary by assay manufacturer. Always reference lab-specific ranges.',
    'biomarkers',
    'reference'
);

-- Done!
-- Next steps:
-- 1. Enable pgvector extension if using semantic search: CREATE EXTENSION IF NOT EXISTS vector;
-- 2. Deploy the edge function: supabase functions deploy npiq-chat
-- 3. Set secrets: supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
