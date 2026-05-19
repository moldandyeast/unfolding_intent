# intent-unfold

> prompt → tree → ui → output

A small experiment in interfaces that grow themselves.

You type what you want to do. A language model decomposes your intent into a tree of concrete UI primitives — tags, sliders, lists, dates, pickers. The renderer walks the tree and the interface appears, already populated with sensible defaults. You adjust the bits that matter. Then it gives you back what you actually wanted: a paragraph of prose for you, and a structured JSON payload for whatever agent comes next.

Most software asks you to learn its shape. This one tries the opposite — it learns yours, then folds itself around it.

## How it works

```
your prompt
    │
    ▼
[ unfold ]  ← claude returns a JSON tree of primitives
    │
    ▼
a live interface
    │
    ▼
[ generate ] ── prose (human-readable)
            ╰── json   (agent-readable)
```

Three Claude calls. The first builds the UI from your intent. The other two — running in parallel — turn your filled-in interface into two parallel renderings of the same result: one for a reader, one for a machine. Copy either.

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

- React + Vite for the UI (single component, ~600 lines including the primitive renderers)
- Hono on a Cloudflare Worker for `/api/models`, `/api/unfold`, `/api/generate`, `/api/generate-json`
- Workers Static Assets serves the build; same origin, no CORS plumbing
- Vitest for unit tests (29 of them, covering every endpoint and helper)
- System prompts live server-side, never shipped in the bundle

No database, no auth, no telemetry. Each session is fresh.

## What's here (v0.1)

- Live model picker, filtered to the latest Claude family
- Dual output: prose + JSON, side-by-side, copy each
- First-run gate when no key is set
- Per-call error surfacing (invalid key, model returned non-JSON, etc.)

## What's next (signaled, not designed)

- Streaming responses
- Share links — collapse a {prompt, tree, state, output} into a URL
- Per-call model selection
- Custom system prompts
- Direct send to MCP / agent endpoints (today: copy from clipboard)

## Try

```
Plan a weekend trip to Lisbon
Set up a morning routine
Draft a cold email to a recruiter
Help me pick a domain name for my startup
```

Each turns into its own interface in two or three seconds. None of them look alike. That is, in some quiet way, the point.

## License

MIT. Take it apart, rebuild it, ship something stranger.
