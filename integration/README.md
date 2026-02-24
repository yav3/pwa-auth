# NPIQ Chat Integration Kit

One Edge Function. Three contexts. Any platform.

A complete integration kit for adding AI-powered chat to any web application. Built on Supabase Edge Functions and the Claude API, with context-aware system prompts that switch the AI personality based on the platform.

## Architecture

```
┌─────────────────────┐     ┌──────────────────────┐     ┌──────────────┐
│   Your Application   │     │  Supabase Edge Func  │     │  Claude API  │
│                      │────>│                      │────>│              │
│  Widget / React /    │     │  - Auth validation    │     │  - Sonnet    │
│  Script tag          │<────│  - Context routing    │<────│  - 1024 tok  │
│                      │     │  - Conversation log   │     │              │
└─────────────────────┘     └──────────────────────┘     └──────────────┘
                                       │
                                       v
                              ┌──────────────────┐
                              │   Supabase DB     │
                              │  - npiq_docs      │
                              │  - npiq_convos    │
                              │  - analytics      │
                              └──────────────────┘
```

## File Manifest (9 files)

| File | Purpose |
|------|---------|
| `widget/npiq-chat-widget.js` | Embeddable vanilla JS widget — single `<script>` tag |
| `react/NPIQChat.jsx` | React components: `NPIQChatWidget`, `NPIQChatPanel`, `NPIQChatTab` |
| `supabase/functions/npiq-chat/index.ts` | Supabase Edge Function — Claude API proxy with logging |
| `supabase/migrations/001_npiq_tables.sql` | Database schema — docs table (RAG) + conversation log |
| `platforms/rev-grow-integration.html` | rev-grow.org — copy-paste script tag snippet |
| `platforms/hans-cockpit-integration.jsx` | Hans Cockpit — 3 React integration patterns |
| `platforms/grn-eeg-integration.jsx` | GRN EEG Dashboard — 3 React layout options |
| `demo/index.html` | Live demo page with inline panels + floating widget |
| `README.md` | This documentation |

## Quick Start

### 1. Try the Demo (No Setup)

```bash
cd integration/demo
python3 -m http.server 8080
# Open http://localhost:8080
```

The demo runs in **mock mode** — no API keys needed. Both the floating widget and inline panels work with simulated responses.

### 2. Deploy to Production (3 Steps)

**Step 1: Deploy the Edge Function**
```bash
supabase functions deploy npiq-chat
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
```

**Step 2: Run the SQL Migration**
```bash
supabase db push
# Or paste migrations/001_npiq_tables.sql into the Supabase SQL Editor
```

**Step 3: Add to Your Platform**

Pick the integration that matches your stack:

#### rev-grow.org (Any HTML site)
```html
<script src="https://your-cdn.com/npiq-chat-widget.js"
  data-supabase-url="https://YOUR_PROJECT.supabase.co"
  data-supabase-anon-key="YOUR_ANON_KEY"
  data-context="general"
  data-position="bottom-right">
</script>
```

#### Hans Cockpit (React)
```jsx
import { NPIQChatWidget } from './components/NPIQChat';

function App() {
  return (
    <>
      <YourCockpit />
      <NPIQChatWidget context="finance" />
    </>
  );
}
```

#### GRN EEG Dashboard (React)
```jsx
import { NPIQChatWidget } from './components/NPIQChat';

function App() {
  return (
    <>
      <EEGDashboard />
      <NPIQChatWidget context="clinical" />
    </>
  );
}
```

## Contexts

All three platforms hit the **same Edge Function**. The `context` parameter switches the system prompt:

| Context | Platform | AI Personality |
|---------|----------|---------------|
| `finance` | Receipt Vault, Hans Cockpit | CFO-grade financial analysis, budgets, tax, vendor risk, SOX compliance |
| `clinical` | GRN EEG Dashboard | EEG interpretation, biomarker analysis, clinical decision support |
| `biomarkers` | Research tools | Statistical analysis, marker panels, correlation interpretation |
| `general` | rev-grow.org, any site | General-purpose enterprise assistant |

## Widget API (Vanilla JS)

The script tag widget exposes a global `NPIQChat` object:

```javascript
NPIQChat.open();                    // Open the chat panel
NPIQChat.close();                   // Close the chat panel
NPIQChat.toggle();                  // Toggle open/close
NPIQChat.sendMessage('Hello');      // Send a message programmatically
NPIQChat.setContext('clinical');    // Switch context on the fly
NPIQChat.getMessages();             // Get all messages as array
NPIQChat.clearMessages();           // Clear chat and start new session
NPIQChat.destroy();                 // Remove widget from DOM
```

### Widget Attributes

| Attribute | Values | Default | Description |
|-----------|--------|---------|-------------|
| `data-supabase-url` | URL | `""` | Your Supabase project URL |
| `data-supabase-anon-key` | String | `""` | Your Supabase anon key |
| `data-context` | `finance\|clinical\|biomarkers\|general` | `general` | AI context/personality |
| `data-position` | `bottom-right\|bottom-left\|top-right\|top-left` | `bottom-right` | Widget position |
| `data-theme` | `light\|dark\|auto` | `light` | Color theme |
| `data-title` | String | `NPIQ Assistant` | Header title |
| `data-placeholder` | String | `Ask me anything...` | Input placeholder |
| `data-greeting` | String | `Hello! How can I help?` | Initial AI message |
| `data-mock` | `true\|false` | `false` | Use mock responses (no API needed) |
| `data-max-history` | Number | `50` | Max messages to keep in memory |

## React Components

### `NPIQChatWidget` — Floating FAB
```jsx
<NPIQChatWidget
  context="finance"          // AI context
  position="bottom-right"    // FAB position
  greeting="Hello!"          // First message
  placeholder="Ask..."       // Input placeholder
/>
```

### `NPIQChatPanel` — Inline Panel
```jsx
<NPIQChatPanel
  context="clinical"
  style={{ height: 500 }}    // Container height
  greeting="Ready to assist."
/>
```

### `NPIQChatTab` — Full Dashboard Tab
```jsx
<NPIQChatTab
  context="biomarkers"       // Takes full container height
  greeting="Analysis ready."
/>
```

## Platform Integration Patterns

Each platform file demonstrates three integration patterns:

| Pattern | Component | Use Case |
|---------|-----------|----------|
| **A. Floating Widget** | `NPIQChatWidget` | Always available, zero layout changes |
| **B. Sidebar Panel** | `NPIQChatPanel` | Side-by-side with main content, collapsible |
| **C. Dashboard Tab** | `NPIQChatTab` | Full content area, tabbed navigation |

See the platform-specific files for complete, copy-paste-ready implementations.

## Database Schema

The migration creates two tables and two analytics views:

### `npiq_docs` — RAG Knowledge Base
Store documents, policies, and reference material for the AI to reference.
- Full-text search index
- pgvector embedding column (for semantic search)
- Context and category filtering
- Row-level security (authenticated read, service role write)

### `npiq_conversations` — Conversation Log
Every chat exchange is logged for analytics, debugging, and compliance.
- Grouped by `conversation_id`
- Token usage and latency tracking
- Context and user association
- Row-level security (users see own data)

### Analytics Views
- `npiq_daily_stats` — Daily message/session counts by context
- `npiq_top_questions` — Frequently asked questions for FAQ generation

## Security

- **API key isolation**: Your Anthropic API key is set as a Supabase secret. It never reaches the client.
- **Row-level security**: Both tables have RLS policies enforced.
- **Input validation**: Messages are sanitized, length-capped, and history-limited in the Edge Function.
- **CORS**: Configured for cross-origin access from any of your platforms.

## Environment Variables

### Edge Function (Supabase Secrets)
```
ANTHROPIC_API_KEY=sk-ant-...     # Required — your Claude API key
```

### React Apps (.env)
```
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
```

If `VITE_SUPABASE_URL` is not set, the React component automatically falls back to mock mode.
