# intent-unfold

> prompt → tree → ui → briefs → ... (all the way down)

A small experiment in fractal context-gathering for agent orchestration.

You state an intent. A language model decomposes it into a tree of concrete UI primitives — tags, sliders, lists, dates, pickers. You fill them in. The filled context decomposes into a set of agent briefs — each one a self-contained intent that some downstream agent can pick up. And each brief is itself an intent: click "unfold this" and you get a new UI, a new context, a new set of sub-briefs. Recurse until the leaves are concrete enough for an agent to execute.

Today this stops at the briefs. The agents themselves aren't dispatched yet — they need web access we don't have. But the structure is there: a tree of intents that bottoms out at things-an-agent-can-do. When the runtime exists, the leaves activate and the results fold back up the tree.

## How it works

```
your intent
    │
    ▼
[ unfold ]  ← claude returns a JSON tree of UI primitives
    │
    ▼
fill in the UI
    │
    ▼
[ decompose ] ← claude returns { summary, briefs[] }
    │
    ▼
for each brief:
  - copy its json (hand to your own agent runtime)
  - or [ unfold this ] → repeat from the top with the brief as new intent
```

Each brief carries enough to be executed independently: a role, a goal, a system prompt, a user message with context baked in, required inputs, an expected output schema, and a `tools_needed` hint.

## Run it

You bring your own Anthropic API key. It lives in your browser's `localStorage` and is forwarded to Claude per-call. The Worker never stores it.

```bash
npm install
npm run dev        # wrangler dev — serves UI + API on localhost:8787
```

Open the page, drop your `sk-ant-...` key in **settings**, pick a model (the dropdown is filled live from `/v1/models`, filtered to the Claude 4.x family), and type something.

```bash
npm run deploy     # vite build && wrangler deploy
```

## Tech

- React + Vite for the UI (per-level component, recursively instantiated)
- Hono on a Cloudflare Worker for `/api/models`, `/api/unfold`, `/api/decompose`
- Workers Static Assets serves the build; same origin, no CORS plumbing
- Vitest for unit tests, covering every endpoint and helper
- System prompts live server-side, never shipped in the bundle

No database, no auth, no telemetry. Each session is fresh.

## What's here (v0.2)

- Live model picker, filtered to the latest Claude family
- Decompose any intent into 2-6 agent briefs
- Each brief: copy as JSON, or recursively unfold into its own intent
- Vertical drill-down — the page grows downward as you go deeper
- Per-level breadcrumb chain

## What's next (signaled, not designed)

- **Dispatch**: actually executing the leaf briefs against an agent runtime
- **Fold-back**: when leaves resolve, propagate results up the tree and synthesize parent answers
- Per-brief recommended model
- Share links / persistence
- Streaming responses

## Try

```
Plan a weekend trip to Lisbon
Set up a morning routine
Draft a cold email to a recruiter
Help me pick a domain name for my startup
```

Each turns into its own UI in a few seconds, then a set of agent briefs, then — if you click into them — a deeper layer of UI and sub-briefs. The tree is as deep as the intent is vague.

## License

MIT. Take it apart, rebuild it, ship something stranger.
