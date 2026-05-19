import { useState, useEffect, useRef } from "react";

// ─── System prompt for the unfolder ──────────────────────────────────

const SYSTEM_PROMPT = `You decompose a user intent into a flow tree whose leaves are concrete UI primitives. Output ONE JSON object, no prose, no markdown fences.

Schema:
{
  "intent": "<verb.noun(args)>",
  "summary": "<one sentence>",
  "root": { "label": "<intent>", "children": [Node, ...] }
}

Node is GROUP or PRIMITIVE.
GROUP: { "label": "<phase>", "children": [Node, ...] }
PRIMITIVE: { "id": "<id>", "label": "<short>", "prim": "<type>", "config": {...} }

Primitive types (config shape after each):
- tags          { options: [4-7 strings], default: [strings] }
- multi-pick    { options: [3-6 strings], default: [strings] }
- single-pick   { options: [2-5 strings], default: string }
- segmented     { options: [{value, label}], default: value }
- list-editor   { default: [strings], placeholder: string }
- sliders       { names: [3-5 strings], defaults: { name: 50 } }
- text-input    { placeholder: string, default: string }
- textarea      { placeholder: string, default: string, rows: 3 }
- date          { default: "YYYY-MM-DD" }
- date-range    { default: ["YYYY-MM-DD","YYYY-MM-DD"] }
- number        { min, max, default, suffix: string }
- button        { label: string }
- display       { template: "text with {{id}} refs" }

Rules:
- 3-5 top-level groups under root. Group labels are single lowercase words (collect, pick, configure, review, send...).
- 4-8 primitives total.
- Populate sensible defaults so UI is alive on first render.
- ALWAYS end with a button primitive.
- Include a "display" near the end that references chosen ids in its template.
- IDs are lowercase-hyphenated, unique.
- Output ONLY the JSON object.`;

// ─── Suggestions ─────────────────────────────────────────────────────

const SUGGESTIONS = [
  "Plan a weekend trip to Lisbon",
  "Help me pick a domain name for my startup",
  "Set up a morning routine",
  "Decide between three apartments",
  "Cancel my streaming subscription",
  "Draft a cold email to a recruiter",
];

// ─── Tree helpers ────────────────────────────────────────────────────

function flattenTree(node, prefix = "", isLast = true, isRoot = true) {
  const lines = [];
  if (isRoot) {
    lines.push({ id: null, prefix: "", label: node.label, prim: null, isRoot: true });
  } else {
    const connector = isLast ? "└─ " : "├─ ";
    lines.push({
      id: node.id || null,
      prefix: prefix + connector,
      label: node.label,
      prim: node.prim || null,
      isLeaf: !node.children,
      isGroup: !!node.children,
    });
  }
  if (node.children) {
    const childPrefix = isRoot ? "" : prefix + (isLast ? "   " : "│  ");
    node.children.forEach((c, i) => {
      const childLines = flattenTree(c, childPrefix, i === node.children.length - 1, false);
      lines.push(...childLines);
    });
  }
  return lines;
}

function initStateFromTree(node, state = {}) {
  if (!node) return state;
  if (node.children) {
    for (const c of node.children) initStateFromTree(c, state);
    return state;
  }
  const c = node.config || {};
  switch (node.prim) {
    case "tags":
    case "multi-pick":
      state[node.id] = Array.isArray(c.default) ? [...c.default] : []; break;
    case "list-editor":
      state[node.id] = Array.isArray(c.default) ? [...c.default] : []; break;
    case "single-pick":
    case "segmented":
      state[node.id] = c.default !== undefined ? c.default : null; break;
    case "sliders":
      state[node.id] = c.defaults ? { ...c.defaults } : {}; break;
    case "text-input":
    case "textarea":
    case "date":
      state[node.id] = c.default || ""; break;
    case "date-range":
      state[node.id] = Array.isArray(c.default) ? [...c.default] : ["", ""]; break;
    case "number":
      state[node.id] = c.default !== undefined ? c.default : 0; break;
    case "button":
      state[node.id] = false; break;
    case "display":
      state[node.id] = null; break;
    default:
      state[node.id] = null;
  }
  return state;
}

function fmtVal(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.length === 0 ? "—" : v.join(", ");
  if (typeof v === "object") {
    const entries = Object.entries(v).filter(([, n]) => n !== undefined);
    if (entries.length === 0) return "—";
    return entries.map(([k, n]) => `${k} ${n}`).join(", ");
  }
  if (typeof v === "boolean") return v ? "yes" : "no";
  return String(v);
}

function interpolate(template, state) {
  return (template || "").replace(/\{\{([^}]+)\}\}/g, (_, id) => fmtVal(state[id.trim()]));
}

// ─── Primitive renderer ──────────────────────────────────────────────

function ListEditor({ value, onChange, placeholder }) {
  const [newItem, setNewItem] = useState("");
  const add = () => {
    if (newItem.trim()) {
      onChange([...value, newItem.trim()]);
      setNewItem("");
    }
  };
  return (
    <div className="p-list-editor">
      {value.map((item, i) => (
        <div key={i} className="p-list-row">
          <span className="p-list-idx">{String(i + 1).padStart(2, "0")}</span>
          <input className="p-list-input" value={item}
            onChange={e => onChange(value.map((it, j) => j === i ? e.target.value : it))} />
          <button className="p-list-x" onClick={() => onChange(value.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <div className="p-list-row p-list-add">
        <span className="p-list-idx">+</span>
        <input className="p-list-input" value={newItem}
          placeholder={placeholder || "add item"}
          onChange={e => setNewItem(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); }}} />
        <button className="p-list-x p-list-add-btn" onClick={add}>+</button>
      </div>
    </div>
  );
}

function PrimRender({ node, state, setStateVal }) {
  const id = node.id;
  const v = state[id];
  const set = (newV) => setStateVal(id, newV);
  const c = node.config || {};

  switch (node.prim) {
    case "tags":
      return (
        <div className="p-tags">
          {(c.options || []).map(o => (
            <button key={o} className={`p-tag${(v || []).includes(o) ? " on" : ""}`}
              onClick={() => set((v || []).includes(o) ? (v || []).filter(x => x !== o) : [...(v || []), o])}>
              {o}
            </button>
          ))}
        </div>
      );

    case "multi-pick":
      return (
        <div className="p-multi">
          {(c.options || []).map(o => (
            <button key={o} className={`p-person${(v || []).includes(o) ? " on" : ""}`}
              onClick={() => set((v || []).includes(o) ? (v || []).filter(x => x !== o) : [...(v || []), o])}>
              <span className="p-check"></span>
              <span>{o}</span>
            </button>
          ))}
        </div>
      );

    case "single-pick":
      return (
        <div className="p-single">
          {(c.options || []).map(o => (
            <button key={o} className={`p-radio-row${v === o ? " on" : ""}`}
              onClick={() => set(o)}>
              <span className="p-radio"></span>
              <span>{o}</span>
            </button>
          ))}
        </div>
      );

    case "segmented":
      return (
        <div className="p-seg">
          {(c.options || []).map(o => (
            <button key={o.value} className={`p-seg-btn${v === o.value ? " on" : ""}`}
              onClick={() => set(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      );

    case "list-editor":
      return <ListEditor value={v || []} onChange={set} placeholder={c.placeholder} />;

    case "sliders":
      return (
        <div className="p-sliders">
          {(c.names || []).map(name => (
            <div key={name} className="p-slider-row">
              <span className="p-slider-label">{name}</span>
              <input type="range" min="0" max="100"
                value={(v && v[name]) ?? 50}
                onChange={e => set({ ...(v || {}), [name]: +e.target.value })} />
              <span className="p-slider-val">{(v && v[name]) ?? 50}</span>
            </div>
          ))}
        </div>
      );

    case "text-input":
      return <input className="p-input" type="text" value={v || ""}
        onChange={e => set(e.target.value)} placeholder={c.placeholder} />;

    case "textarea":
      return <textarea className="p-textarea" rows={c.rows || 3} value={v || ""}
        onChange={e => set(e.target.value)} placeholder={c.placeholder} />;

    case "date":
      return <input className="p-input p-date" type="date" value={v || ""}
        onChange={e => set(e.target.value)} />;

    case "date-range":
      return (
        <div className="p-range">
          <input type="date" value={(v && v[0]) || ""}
            onChange={e => set([e.target.value, (v && v[1]) || ""])} />
          <span className="p-range-arrow">→</span>
          <input type="date" value={(v && v[1]) || ""}
            onChange={e => set([(v && v[0]) || "", e.target.value])} />
        </div>
      );

    case "number":
      return (
        <div className="p-number">
          <input type="number" min={c.min} max={c.max}
            value={v ?? 0} onChange={e => set(+e.target.value)} />
          {c.suffix && <span className="p-number-suffix">{c.suffix}</span>}
        </div>
      );

    case "button":
      return (
        <button className={`p-btn${v ? " done" : ""}`}
          onClick={() => set(true)}>
          {v ? `✓ ${c.label || node.label}` : (c.label || node.label)}
        </button>
      );

    case "display":
      return <div className="p-display">{interpolate(c.template, state)}</div>;

    default:
      return <div className="p-unknown">unknown primitive: <code>{node.prim}</code></div>;
  }
}

function PrimBlock({ node, state, setStateVal, hoveredId, setHoveredId }) {
  const hov = hoveredId === node.id;
  return (
    <div className="prim-block"
      onMouseEnter={() => setHoveredId(node.id)}
      onMouseLeave={() => setHoveredId(null)}>
      <div className="prim-label">{node.label}</div>
      <div className={`prim-frame${hov ? " hov" : ""}`}>
        <PrimRender node={node} state={state} setStateVal={setStateVal} />
      </div>
    </div>
  );
}

function NodeRender({ node, state, setStateVal, hoveredId, setHoveredId, depth = 0 }) {
  if (node.children) {
    return (
      <div className={`prim-group depth-${depth}`}>
        <div className="prim-group-head">{node.label}</div>
        <div className="prim-group-body">
          {node.children.map((c, i) => (
            <NodeRender key={i} node={c} state={state} setStateVal={setStateVal}
              hoveredId={hoveredId} setHoveredId={setHoveredId} depth={depth + 1} />
          ))}
        </div>
      </div>
    );
  }
  return <PrimBlock node={node} state={state} setStateVal={setStateVal}
    hoveredId={hoveredId} setHoveredId={setHoveredId} />;
}

// ─── Main component ──────────────────────────────────────────────────

export default function IntentToUI() {
  const [prompt, setPrompt] = useState("");
  const [tree, setTree] = useState(null);
  const [intent, setIntent] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [primState, setPrimState] = useState({});
  const [hoveredId, setHoveredId] = useState(null);
  const [output, setOutput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(null);
  const inputRef = useRef(null);

  const unfold = async (text) => {
    setLoading(true);
    setError(null);
    try {
      const userMessage = `${SYSTEM_PROMPT}\n\n— — — — —\n\nUser intent: ${text}\n\nReturn the JSON object now, with no surrounding prose, no markdown fences.`;
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: userMessage }],
        }),
      });
      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`API ${response.status}: ${errBody.slice(0, 200)}`);
      }
      const data = await response.json();
      const respText = (data.content || [])
        .map(b => (b.type === "text" ? b.text : ""))
        .join("");
      if (!respText) throw new Error("empty response from model");
      let clean = respText.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
      const s = clean.indexOf("{");
      const e = clean.lastIndexOf("}");
      if (s !== -1 && e !== -1) clean = clean.slice(s, e + 1);
      const parsed = JSON.parse(clean);
      if (!parsed.root) throw new Error("missing root in response");
      setIntent(parsed.intent || "");
      setSummary(parsed.summary || "");
      setTree(parsed.root);
      setPrimState(initStateFromTree(parsed.root));
      setHoveredId(null);
    } catch (err) {
      console.error("unfold error:", err);
      setError(err.message || "Failed to unfold");
    } finally {
      setLoading(false);
    }
  };

  const handleUnfold = () => {
    if (loading) return;
    const t = prompt.trim();
    if (!t) {
      inputRef.current?.focus();
      return;
    }
    unfold(t);
  };
  const useSuggestion = (s) => { setPrompt(s); unfold(s); };
  const clear = () => {
    setTree(null); setIntent(""); setSummary("");
    setPrimState({}); setHoveredId(null); setError(null);
    setOutput(""); setGenError(null);
  };
  const refold = () => prompt.trim() && unfold(prompt.trim());
  const setStateVal = (id, val) => setPrimState(s => ({ ...s, [id]: val }));

  const generate = async () => {
    if (generating || !tree) return;
    setGenerating(true);
    setGenError(null);
    try {
      // Strip out null/false sentinels (button=clicked flag, display=null) for clarity
      const filtered = {};
      for (const [k, v] of Object.entries(primState)) {
        if (v === null || v === false) continue;
        filtered[k] = v;
      }
      const userMessage = `The user's original prompt was: "${prompt.trim()}"
Resolved intent: ${intent}

After the intent unfolded into a UI, they filled in these values:
${JSON.stringify(filtered, null, 2)}

Now produce what they actually want — the trip itinerary, the draft email, the schedule, the recommendation, the calculation, etc. Skip preamble. Don't restate their inputs. Just produce the useful output.

Format: plain text. Paragraph breaks for structure. Hyphen-prefixed lines for lists. No markdown headings, no bold, no italics. Keep under 250 words.`;

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: userMessage }],
        }),
      });
      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`api ${response.status}: ${errBody.slice(0, 200)}`);
      }
      const data = await response.json();
      const text = (data.content || []).map(b => (b.type === "text" ? b.text : "")).join("");
      setOutput(text.trim());
    } catch (err) {
      console.error("generate error:", err);
      setGenError(err.message || "failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const treeLines = tree
    ? flattenTree({ label: intent || tree.label || "intent", children: tree.children || [] })
    : [];

  useEffect(() => {
    if (inputRef.current && !tree) inputRef.current.focus();
  }, [tree]);

  useEffect(() => {
    setOutput("");
    setGenError(null);
  }, [tree]);

  return (
    <div className="swiss">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700&display=swap');

        .swiss {
          font-family: 'JetBrains Mono', 'Courier New', monospace;
          font-size: 12.5px; line-height: 1.5;
          color: #F3F3F3; background: #1B1B1B;
          min-height: 100vh; padding: 20px;
          font-feature-settings: "tnum" 1;
          -webkit-font-smoothing: antialiased;
        }
        .container {
          width: 100%;
          border: 1px solid #2a2a2a;
          background: #161616;
        }

        /* Masthead — terminal title bar */
        .mast {
          display: flex; align-items: center; justify-content: space-between;
          padding: 6px 14px;
          background: #161616; color: #F3F3F3;
          border-bottom: 1px solid #2a2a2a;
        }
        .mast-left { display: flex; align-items: center; gap: 8px; }
        .mast-dot { color: #EC9494; }
        .mast-title { font-size: 11px; font-weight: 700; letter-spacing: 0.02em; }
        .mast-meta { font-size: 10px; color: #5D5C5C; letter-spacing: 0.04em; }

        /* Sections */
        .section {
          padding: 18px 22px 22px;
          border-bottom: 1px solid #2a2a2a;
          display: grid; grid-template-columns: 44px 1fr;
          gap: 12px; align-items: start;
          position: relative;
        }
        .section:last-of-type { border-bottom: none; }
        .sec-num {
          font-size: 10px; color: #5D5C5C;
          padding-top: 2px;
          padding-right: 10px;
          border-right: 1px solid #2a2a2a;
          align-self: stretch;
          letter-spacing: 0.05em;
        }
        @media (max-width: 640px) {
          .section { grid-template-columns: 1fr; gap: 8px; padding: 14px 14px 16px; }
          .sec-num { padding-top: 0; padding-right: 0; border-right: none; border-bottom: 1px solid #2a2a2a; padding-bottom: 4px; }
        }

        /* Hero */
        .hero { display: grid; grid-template-columns: 0.9fr 1.1fr; gap: 28px; align-items: start; }
        @media (max-width: 760px) { .hero { grid-template-columns: 1fr; gap: 12px; } }
        .hero h1 {
          font-size: 18px; font-weight: 700; line-height: 1.25;
          letter-spacing: -0.005em; margin: 0;
          color: #F3F3F3;
        }
        .hero h1 .red {
          background: #A27FED; color: #1B1B1B;
          padding: 1px 6px; margin-left: 2px;
        }
        .hero .dek { font-size: 12px; color: #b0b0b0; margin: 0; line-height: 1.6; max-width: 480px; }
        .hero .dek + .dek { margin-top: 8px; }

        /* Labels */
        .label {
          font-size: 10px; color: #5D5C5C;
          margin-bottom: 8px; display: block;
          letter-spacing: 0.02em;
        }
        .label::before { content: '> '; color: #82C7F5; }

        /* Prompt input */
        .prompt-frame {
          border: 1px solid #2a2a2a;
          background: #1B1B1B;
          margin-bottom: 10px;
        }
        .prompt-frame textarea {
          width: 100%; border: none; outline: none; resize: none;
          font-family: 'JetBrains Mono', monospace;
          font-size: 13px; line-height: 1.55;
          padding: 9px 12px 4px;
          background: transparent; color: #F3F3F3;
        }
        .prompt-frame textarea::placeholder { color: #5D5C5C; }
        .prompt-actions {
          display: flex; justify-content: space-between; align-items: center;
          padding: 4px 12px 8px; gap: 12px;
        }
        .prompt-hint { font-size: 10px; color: #5D5C5C; }
        .unfold-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; font-weight: 700;
          padding: 5px 12px;
          background: #90E9A2; color: #1B1B1B;
          border: none; cursor: pointer;
        }
        .unfold-btn:hover:not(:disabled) { background: #82C7F5; }
        .unfold-btn:disabled { background: #5D5C5C; color: #1B1B1B; cursor: wait; }
        .unfold-btn.loading { background: #F2B151; color: #1B1B1B; }

        /* Suggestions */
        .suggestions {
          font-size: 11px; color: #5D5C5C;
          line-height: 1.9;
          display: flex; flex-wrap: wrap; align-items: baseline;
          gap: 0;
        }
        .sug-label { color: #82C7F5; margin-right: 8px; font-weight: 500; }
        .sug-chip {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px;
          background: transparent; border: none; cursor: pointer;
          color: #F3F3F3; padding: 0;
        }
        .sug-chip:hover { color: #90E9A2; }
        .sug-chip:disabled { color: #5D5C5C; cursor: not-allowed; }
        .sug-sep { color: #5D5C5C; padding: 0 6px; }

        .err {
          color: #EC9494; font-size: 11px;
          margin-top: 8px;
          padding: 4px 8px;
          background: rgba(236, 148, 148, 0.08);
          border: 1px solid #EC9494;
        }
        .err::before { content: '!  '; font-weight: 700; }

        /* Intent line */
        .intent-line {
          font-size: 13px; color: #F3F3F3;
          margin-bottom: 4px; font-weight: 500;
        }
        .intent-line .arrow { color: #90E9A2; margin: 0 6px; }
        .intent-summary {
          font-size: 11.5px; color: #b0b0b0;
          margin-bottom: 18px; max-width: 640px;
          line-height: 1.55;
        }
        .intent-summary::before { content: '# '; color: #5D5C5C; }

        /* Toolbar */
        .toolbar { display: flex; gap: 6px; margin-bottom: 16px; }
        .tool-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 10.5px;
          padding: 3px 9px;
          background: transparent; color: #5D5C5C;
          border: 1px solid #5D5C5C; cursor: pointer;
        }
        .tool-btn:hover { color: #F3F3F3; border-color: #F3F3F3; }

        /* Split */
        .split {
          display: grid;
          grid-template-columns: minmax(0, 0.75fr) 1px minmax(0, 1fr);
          gap: 20px;
          align-items: start;
        }
        .split-rule { background: #2a2a2a; align-self: stretch; min-height: 100%; }
        @media (max-width: 900px) {
          .split { grid-template-columns: 1fr; gap: 16px; }
          .split-rule { display: none; }
        }

        /* Tree */
        .tree { font-size: 12px; line-height: 1.7; }
        .tree-row {
          display: flex; align-items: baseline;
          padding: 0 8px 0 4px;
        }
        .tree-row.root { font-weight: 700; color: #F3F3F3; }
        .tree-row.leaf { cursor: default; }
        .tree-row.leaf:hover,
        .tree-row.leaf.active {
          background: #82C7F5; color: #1B1B1B;
        }
        .tree-row.leaf:hover .tree-prefix,
        .tree-row.leaf.active .tree-prefix { color: #1B1B1B; opacity: 0.5; }
        .tree-row.leaf:hover .tree-prim,
        .tree-row.leaf.active .tree-prim { color: #1B1B1B; opacity: 0.6; }
        .tree-prefix { color: #5D5C5C; white-space: pre; }
        .tree-label { color: #F3F3F3; }
        .tree-row.leaf .tree-label { color: #b0b0b0; }
        .tree-row.leaf:hover .tree-label,
        .tree-row.leaf.active .tree-label { color: #1B1B1B; font-weight: 700; }
        .tree-prim { color: #5D5C5C; margin-left: 10px; }

        /* Primitives panel */
        .prims { display: flex; flex-direction: column; gap: 14px; font-size: 12px; }
        .prim-group { padding-bottom: 14px; }
        .prim-group + .prim-group { border-top: 1px dashed #2a2a2a; padding-top: 14px; }
        .prim-group.depth-1 > .prim-group-head {
          font-size: 11px; font-weight: 700; color: #F3F3F3; margin-bottom: 10px;
        }
        .prim-group.depth-1 > .prim-group-head::before { content: '## '; color: #F2B151; }
        .prim-group.depth-2 > .prim-group-head {
          font-size: 11px; color: #5D5C5C; margin-bottom: 6px;
        }
        .prim-group.depth-2 > .prim-group-head::before { content: '### '; color: #5D5C5C; }
        .prim-group-body { display: flex; flex-direction: column; gap: 10px; }

        .prim-block { }
        .prim-label { font-size: 10.5px; color: #5D5C5C; margin-bottom: 4px; }
        .prim-label::before { content: '· '; color: #82C7F5; }
        .prim-frame { padding: 4px 0; transition: background 0.1s; }
        .prim-frame.hov { background: rgba(130, 199, 245, 0.08); padding: 4px 8px; margin: 0 -8px; }

        /* Tags */
        .p-tags { display: flex; flex-wrap: wrap; gap: 4px; }
        .p-tag {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; padding: 2px 8px;
          background: transparent; border: 1px solid #5D5C5C; color: #5D5C5C;
          cursor: pointer;
        }
        .p-tag:hover { border-color: #F3F3F3; color: #F3F3F3; }
        .p-tag.on { background: #90E9A2; color: #1B1B1B; border-color: #90E9A2; }

        /* Multi / single pick */
        .p-multi, .p-single { display: flex; flex-direction: column; }
        .p-person, .p-radio-row {
          display: flex; align-items: center; gap: 10px;
          padding: 3px 0; cursor: pointer;
          background: transparent; border: none; width: 100%; text-align: left;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; color: #b0b0b0;
        }
        .p-person:hover, .p-radio-row:hover { color: #F3F3F3; }
        .p-person.on, .p-radio-row.on { color: #F3F3F3; }
        .p-check, .p-radio {
          font-family: 'JetBrains Mono', monospace;
          color: #5D5C5C; flex-shrink: 0; font-size: 11px;
          width: 18px; text-align: left;
        }
        .p-check::before { content: '[ ]'; }
        .p-person.on .p-check::before { content: '[x]'; color: #90E9A2; }
        .p-radio::before { content: '( )'; }
        .p-radio-row.on .p-radio::before { content: '(•)'; color: #90E9A2; }

        /* Segmented */
        .p-seg { display: inline-flex; border: 1px solid #5D5C5C; width: fit-content; }
        .p-seg-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; padding: 4px 10px;
          background: transparent; color: #5D5C5C; border: none; cursor: pointer;
        }
        .p-seg-btn + .p-seg-btn { border-left: 1px solid #5D5C5C; }
        .p-seg-btn:hover { color: #F3F3F3; }
        .p-seg-btn.on { background: #90E9A2; color: #1B1B1B; }

        /* List editor */
        .p-list-editor { display: flex; flex-direction: column; }
        .p-list-row { display: grid; grid-template-columns: 22px 1fr 18px; gap: 8px; align-items: center; padding: 2px 0; }
        .p-list-idx { font-size: 10px; color: #5D5C5C; }
        .p-list-input {
          border: none; background: transparent; padding: 2px 0;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; color: #F3F3F3; outline: none; width: 100%;
          border-bottom: 1px dashed transparent;
        }
        .p-list-input:focus { border-bottom-color: #82C7F5; }
        .p-list-input::placeholder { color: #5D5C5C; }
        .p-list-x {
          background: transparent; border: none; color: #5D5C5C;
          cursor: pointer; font-family: 'JetBrains Mono', monospace;
          font-size: 12px; padding: 0;
        }
        .p-list-x:hover { color: #EC9494; }

        /* Sliders */
        .p-sliders { display: flex; flex-direction: column; gap: 3px; }
        .p-slider-row {
          display: grid; grid-template-columns: 90px 1fr 28px;
          gap: 10px; align-items: center; padding: 2px 0;
          font-family: 'JetBrains Mono', monospace; font-size: 11px;
        }
        .p-slider-label { color: #b0b0b0; }
        .p-slider-val { color: #5D5C5C; text-align: right; font-variant-numeric: tabular-nums; }
        .p-slider-row input[type=range] {
          width: 100%; -webkit-appearance: none; appearance: none;
          height: 2px; background: #2a2a2a; outline: none; cursor: pointer;
        }
        .p-slider-row input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 10px; height: 10px; background: #90E9A2;
          cursor: pointer; border-radius: 0;
        }
        .p-slider-row input[type=range]::-moz-range-thumb {
          width: 10px; height: 10px; background: #90E9A2;
          cursor: pointer; border: none; border-radius: 0;
        }

        /* Inputs */
        .p-input, .p-textarea, .p-range input, .p-number input {
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; padding: 4px 8px;
          border: 1px solid #5D5C5C; background: #1B1B1B; color: #F3F3F3;
          border-radius: 0; outline: none; width: 100%;
        }
        .p-textarea { line-height: 1.5; resize: vertical; }
        .p-input:focus, .p-textarea:focus, .p-range input:focus, .p-number input:focus { border-color: #82C7F5; }
        .p-input::placeholder, .p-textarea::placeholder { color: #5D5C5C; }
        .p-range { display: flex; gap: 8px; align-items: center; }
        .p-range-arrow { color: #5D5C5C; }
        .p-number { display: flex; gap: 6px; align-items: baseline; }
        .p-number input { width: 80px; }
        .p-number-suffix { font-size: 11px; color: #5D5C5C; }

        /* Button */
        .p-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px; font-weight: 700;
          padding: 8px 14px;
          background: #90E9A2; color: #1B1B1B;
          border: none; cursor: pointer;
          width: 100%; text-align: left;
        }
        .p-btn::before { content: '$ '; color: #1B1B1B; opacity: 0.5; }
        .p-btn:hover:not(:disabled) { background: #82C7F5; }
        .p-btn.done { background: #82C7F5; cursor: default; }
        .p-btn.done::before { content: '✓ '; color: #1B1B1B; opacity: 1; }

        /* Display */
        .p-display {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11.5px; color: #b0b0b0;
          line-height: 1.6; padding: 6px 10px;
          background: #1B1B1B; border-left: 2px solid #D175AC;
        }
        .p-display::before { content: '~ '; color: #D175AC; }
        .p-unknown { font-size: 11px; color: #5D5C5C; padding: 4px 0; }
        .p-unknown::before { content: '? '; color: #EC9494; }

        /* Generate area */
        .generate-area {
          margin-top: 22px;
          padding-top: 18px;
          border-top: 1px dashed #2a2a2a;
        }
        .gen-btn {
          font-family: 'JetBrains Mono', monospace;
          font-size: 13px; font-weight: 700;
          padding: 12px 18px;
          background: #90E9A2; color: #1B1B1B;
          border: none; cursor: pointer;
          width: 100%; text-align: left;
        }
        .gen-btn::before { content: '$ '; color: #1B1B1B; opacity: 0.45; }
        .gen-btn:hover:not(:disabled) { background: #82C7F5; }
        .gen-btn:disabled { cursor: wait; }
        .gen-btn.loading { background: #F2B151; color: #1B1B1B; }

        .output-block {
          margin-top: 14px;
          padding: 14px 18px;
          background: #1B1B1B;
          border-left: 2px solid #90E9A2;
        }
        .output-content {
          font-family: 'JetBrains Mono', monospace;
          font-size: 12.5px;
          line-height: 1.65;
          color: #F3F3F3;
          white-space: pre-wrap;
          word-break: break-word;
        }
        .output-actions {
          margin-top: 14px;
          padding-top: 10px;
          border-top: 1px dashed #2a2a2a;
          display: flex; gap: 6px;
        }

        /* Loader */
        .loader {
          display: inline-flex; align-items: center;
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; color: #1B1B1B;
        }
        .loader::after {
          content: '_'; margin-left: 4px;
          animation: cursor 1s steps(2) infinite;
        }
        @keyframes cursor { 50% { opacity: 0; } }

        /* Footer */
        .footer-note {
          font-size: 11.5px; color: #b0b0b0;
          line-height: 1.65; max-width: 720px;
        }
        .footer-note code {
          font-family: 'JetBrains Mono', monospace;
          font-size: 11px; color: #F3F3F3;
          background: #2a2a2a; padding: 1px 4px;
        }

        /* Status bar */
        .statusbar {
          display: flex; justify-content: space-between; align-items: center;
          padding: 5px 14px;
          background: #161616; color: #5D5C5C;
          font-size: 10px; letter-spacing: 0.04em;
          border-top: 1px solid #2a2a2a;
        }
        .statusbar .left { color: #90E9A2; }
      `}</style>

      <div className="container">
        <div className="mast">
          <div className="mast-left">
            <span className="mast-dot">●</span>
            <span className="mast-title">intent.tool</span>
          </div>
          <span className="mast-meta">v.04 — mmxxvi</span>
        </div>

        <div className="section">
          <div className="sec-num">01</div>
          <div className="hero">
            <h1>prompt → tree → <span className="red">ui</span></h1>
            <div>
              <p className="dek">A prompt becomes an intent. The intent unfolds — via a language model — into a tree of sub-flows that bottoms out at concrete UI primitives. Walking the tree renders an interface you can actually use.</p>
            </div>
          </div>
        </div>

        <div className="section">
          <div className="sec-num">02</div>
          <div>
            <span className="label">prompt</span>
            <div className="prompt-frame">
              <textarea
                ref={inputRef}
                rows={2}
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleUnfold();
                  }
                }}
                placeholder="what do you want to do?" />
              <div className="prompt-actions">
                <span className="prompt-hint">⌘ + return</span>
                {loading ? (
                  <button className="unfold-btn loading" disabled>
                    <span className="loader">unfolding</span>
                  </button>
                ) : (
                  <button className="unfold-btn" onClick={handleUnfold}>
                    unfold →
                  </button>
                )}
              </div>
            </div>
            <div className="suggestions">
              <span className="sug-label">$ try</span>
              {SUGGESTIONS.map((s, i) => (
                <span key={s}>
                  <button className="sug-chip" onClick={() => useSuggestion(s)} disabled={loading}>{s}</button>
                  {i < SUGGESTIONS.length - 1 && <span className="sug-sep">·</span>}
                </span>
              ))}
            </div>
            {error && <div className="err">{error}</div>}
          </div>
        </div>

        {tree && (
          <div className="section">
            <div className="sec-num">03</div>
            <div>
              {intent && (
                <div className="intent-line">
                  <span style={{color: '#888'}}>intent</span>
                  <span className="arrow">→</span>
                  <span>{intent}</span>
                </div>
              )}
              {summary && <div className="intent-summary">{summary}</div>}

              <div className="toolbar">
                <button className="tool-btn" onClick={refold} disabled={loading}>refold</button>
                <button className="tool-btn" onClick={clear}>clear</button>
              </div>

              <div className="split">
                <div>
                  <span className="label">unfold</span>
                  <div className="tree">
                    {treeLines.map((line, i) => (
                      <div key={i}
                        className={`tree-row${line.isRoot ? " root" : ""}${line.isLeaf ? " leaf" : ""}${line.id && hoveredId === line.id ? " active" : ""}`}
                        onMouseEnter={line.id ? () => setHoveredId(line.id) : undefined}
                        onMouseLeave={line.id ? () => setHoveredId(null) : undefined}>
                        <span className="tree-prefix">{line.prefix}</span>
                        <span className="tree-label">{line.label}</span>
                        {line.prim && <span className="tree-prim">[{line.prim}]</span>}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="split-rule"></div>

                <div>
                  <span className="label">flow</span>
                  <div className="prims">
                    {tree.children && tree.children.map((c, i) => (
                      <NodeRender key={i} node={c}
                        state={primState} setStateVal={setStateVal}
                        hoveredId={hoveredId} setHoveredId={setHoveredId} depth={1} />
                    ))}
                  </div>
                </div>
              </div>

              <div className="generate-area">
                <span className="label">generate</span>
                <button
                  className={`gen-btn${generating ? " loading" : ""}`}
                  onClick={generate}
                  disabled={generating}>
                  {generating ? <span className="loader">generating</span> : "generate output  →"}
                </button>
                {genError && <div className="err">{genError}</div>}
                {output && (
                  <div className="output-block">
                    <div className="output-content">{output}</div>
                    <div className="output-actions">
                      <button className="tool-btn" onClick={generate} disabled={generating}>regenerate</button>
                      <button className="tool-btn" onClick={() => setOutput("")}>clear output</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="section">
          <div className="sec-num">{tree ? "04" : "03"}</div>
          <div className="footer-note">
            <span className="label">how it works</span>
            The prompt goes to a language model with a system prompt defining the available primitive vocabulary — <code>tags</code>, <code>multi-pick</code>, <code>single-pick</code>, <code>segmented</code>, <code>sliders</code>, <code>list-editor</code>, <code>text-input</code>, <code>textarea</code>, <code>date</code>, <code>date-range</code>, <code>number</code>, <code>display</code>, <code>button</code>. The model returns a JSON tree. The renderer walks the tree, initialises state from the defaults, and produces a live interface. Each primitive is bound to a shared state map by its <code>id</code>; <code>display</code> blocks interpolate <code>{`{{id}}`}</code> references to summarise the user's choices.
          </div>
        </div>

        <div className="statusbar">
          <span className="left">● ready</span>
          <span>{tree ? `${treeLines.length - 1} nodes · ${Object.keys(primState).length} primitives` : "no tree"}</span>
        </div>
      </div>
    </div>
  );
}
