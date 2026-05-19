import { useState, useEffect, useRef } from "react";
import { unfold as apiUnfold, generate as apiGenerate, generateJson as apiGenerateJson, ApiError } from "./api.js";
import Settings from "./Settings.jsx";
import { getKey } from "./storage.js";

const SUGGESTIONS = [
  "Plan a weekend trip to Lisbon",
  "Help me pick a domain name for my startup",
  "Set up a morning routine",
  "Decide between three apartments",
  "Cancel my streaming subscription",
  "Draft a cold email to a recruiter",
];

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

export default function App() {
  const [prompt, setPrompt] = useState("");
  const [tree, setTree] = useState(null);
  const [intent, setIntent] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [primState, setPrimState] = useState({});
  const [hoveredId, setHoveredId] = useState(null);
  const [output, setOutput] = useState("");
  const [outputJson, setOutputJson] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(null);
  const [genJsonError, setGenJsonError] = useState(null);
  const [copied, setCopied] = useState(null);
  const [model, setModel] = useState("");
  const [hasKey, setHasKey] = useState(() => !!getKey());
  const [settingsOpen, setSettingsOpen] = useState(() => !getKey());
  const inputRef = useRef(null);

  const unfold = async (text) => {
    if (!model) {
      setError("no model selected — open settings");
      setSettingsOpen(true);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const parsed = await apiUnfold({ model, prompt: text });
      setIntent(parsed.intent || "");
      setSummary(parsed.summary || "");
      setTree(parsed.root);
      setPrimState(initStateFromTree(parsed.root));
      setHoveredId(null);
    } catch (err) {
      console.error("unfold error:", err);
      if (err instanceof ApiError && err.status === 401) {
        setHasKey(false);
        setSettingsOpen(true);
        setError("invalid api key — re-enter in settings");
      } else if (err instanceof ApiError && err.code === "parse_failed") {
        setError(`model did not return JSON: ${(err.raw || "").slice(0, 120)}`);
      } else {
        setError(err.message || "failed to unfold");
      }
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
    setGenJsonError(null);
    const filtered = {};
    for (const [k, v] of Object.entries(primState)) {
      if (v === null || v === false) continue;
      filtered[k] = v;
    }
    const args = { model, prompt: prompt.trim(), intent, primState: filtered };
    const [textResult, jsonResult] = await Promise.allSettled([
      apiGenerate(args),
      apiGenerateJson(args),
    ]);

    if (textResult.status === "fulfilled") {
      setOutput(textResult.value);
    } else {
      const err = textResult.reason;
      console.error("generate (text) error:", err);
      if (err instanceof ApiError && err.status === 401) {
        setHasKey(false);
        setSettingsOpen(true);
        setGenError("invalid api key — re-enter in settings");
      } else {
        setGenError(err.message || "failed to generate text");
      }
    }

    if (jsonResult.status === "fulfilled") {
      setOutputJson(jsonResult.value);
    } else {
      const err = jsonResult.reason;
      console.error("generate (json) error:", err);
      if (err instanceof ApiError && err.code === "parse_failed") {
        setGenJsonError(`model did not return JSON: ${(err.raw || "").slice(0, 120)}`);
      } else if (err instanceof ApiError && err.status === 401) {
        setHasKey(false);
        setSettingsOpen(true);
        setGenJsonError("invalid api key — re-enter in settings");
      } else {
        setGenJsonError(err.message || "failed to generate json");
      }
    }

    setGenerating(false);
  };

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(c => (c === label ? null : c)), 1200);
    } catch (err) {
      console.error("clipboard error:", err);
    }
  };

  const treeLines = tree
    ? flattenTree({ label: intent || tree.label || "intent", children: tree.children || [] })
    : [];

  useEffect(() => {
    if (inputRef.current && !tree && hasKey) inputRef.current.focus();
  }, [tree, hasKey]);

  useEffect(() => {
    setOutput("");
    setOutputJson(null);
    setGenError(null);
    setGenJsonError(null);
  }, [tree]);

  const promptDisabled = !hasKey || loading;

  return (
    <div className="swiss">
      <div className="container">
        <div className="mast">
          <div className="mast-left">
            <span className="mast-dot">●</span>
            <span className="mast-title">intent.tool</span>
          </div>
          <div style={{display: "flex", gap: 10, alignItems: "center"}}>
            <span className="mast-meta">{model || "no model"}</span>
            <button className="tool-btn" onClick={() => setSettingsOpen(o => !o)}>
              {settingsOpen ? "close" : "settings"}
            </button>
          </div>
        </div>

        {settingsOpen && (
          <Settings
            model={model}
            onModelChange={setModel}
            onKeyChange={(k) => setHasKey(!!k)}
            onClose={() => setSettingsOpen(false)}
          />
        )}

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
            {!hasKey && (
              <div className="err" style={{marginBottom: 10}}>no api key set — open settings to add yours</div>
            )}
            <div className="prompt-frame">
              <textarea
                ref={inputRef}
                rows={2}
                value={prompt}
                disabled={promptDisabled}
                onChange={e => setPrompt(e.target.value)}
                onKeyDown={e => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    handleUnfold();
                  }
                }}
                placeholder={hasKey ? "what do you want to do?" : "add an api key in settings first"} />
              <div className="prompt-actions">
                <span className="prompt-hint">⌘ + return</span>
                {loading ? (
                  <button className="unfold-btn loading" disabled>
                    <span className="loader">unfolding</span>
                  </button>
                ) : (
                  <button className="unfold-btn" onClick={handleUnfold} disabled={!hasKey}>
                    unfold →
                  </button>
                )}
              </div>
            </div>
            <div className="suggestions">
              <span className="sug-label">$ try</span>
              {SUGGESTIONS.map((s, i) => (
                <span key={s}>
                  <button className="sug-chip" onClick={() => useSuggestion(s)} disabled={loading || !hasKey}>{s}</button>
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
                {(output || outputJson || genError || genJsonError) && (
                  <div className="output-split">
                    <div className="output-block">
                      <div className="output-head">
                        <span className="output-title">human</span>
                        <button
                          className="tool-btn output-copy"
                          disabled={!output}
                          onClick={() => copyToClipboard(output, "human")}>
                          {copied === "human" ? "copied" : "copy"}
                        </button>
                      </div>
                      {genError && <div className="err">{genError}</div>}
                      {output && <div className="output-content">{output}</div>}
                    </div>

                    <div className="split-rule"></div>

                    <div className="output-block output-block-json">
                      <div className="output-head">
                        <span className="output-title">json</span>
                        <button
                          className="tool-btn output-copy"
                          disabled={!outputJson}
                          onClick={() => copyToClipboard(JSON.stringify(outputJson, null, 2), "json")}>
                          {copied === "json" ? "copied" : "copy"}
                        </button>
                      </div>
                      {genJsonError && <div className="err">{genJsonError}</div>}
                      {outputJson && (
                        <pre className="output-content output-json">{JSON.stringify(outputJson, null, 2)}</pre>
                      )}
                    </div>
                  </div>
                )}
                {(output || outputJson) && (
                  <div className="output-actions">
                    <button className="tool-btn" onClick={generate} disabled={generating}>regenerate</button>
                    <button className="tool-btn" onClick={() => { setOutput(""); setOutputJson(null); }}>clear output</button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="statusbar">
          <span className="left">{hasKey ? "● connected" : "○ no key"}</span>
          <span>{tree ? `${treeLines.length - 1} nodes · ${Object.keys(primState).length} primitives` : "no tree"}</span>
        </div>
      </div>
    </div>
  );
}
