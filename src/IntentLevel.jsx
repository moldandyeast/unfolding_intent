import { useState, useEffect, useRef } from "react";
import { unfold as apiUnfold, decompose as apiDecompose, ApiError } from "./api.js";
import BriefCard from "./BriefCard.jsx";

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
          {c.label || node.label}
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

export default function IntentLevel({
  levelIndex,
  initialIntent,
  model,
  hasKey,
  breadcrumb,
  onBreadcrumbClick,
  onUnfoldBrief,
  unfoldedBriefIds,
  onKeyInvalid,
}) {
  const [prompt, setPrompt] = useState(initialIntent || "");
  const [tree, setTree] = useState(null);
  const [intent, setIntent] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [primState, setPrimState] = useState({});
  const [hoveredId, setHoveredId] = useState(null);
  const [planSummary, setPlanSummary] = useState("");
  const [briefs, setBriefs] = useState([]);
  const [decomposing, setDecomposing] = useState(false);
  const [decomposeError, setDecomposeError] = useState(null);
  const [allCopied, setAllCopied] = useState(false);
  const inputRef = useRef(null);

  const unfold = async (text) => {
    if (!model) {
      setError("no model selected — open settings");
      return;
    }
    setLoading(true);
    setError(null);
    setBriefs([]);
    setPlanSummary("");
    setDecomposeError(null);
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
        onKeyInvalid && onKeyInvalid();
        setError("invalid api key — re-enter in settings");
      } else if (err instanceof ApiError && err.code === "parse_failed") {
        if (err.stopReason === "max_tokens") {
          setError("model response was truncated (hit max_tokens). try a shorter or more focused prompt.");
        } else {
          setError(`model did not return parseable JSON. raw: ${(err.raw || "").slice(0, 160)}`);
        }
      } else if (err instanceof ApiError && err.code === "upstream_error") {
        setError(`upstream ${err.status} — ${(err.detail || "").slice(0, 200) || "anthropic returned an error"}`);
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
    if (!t) { inputRef.current?.focus(); return; }
    unfold(t);
  };
  const useSuggestion = (s) => { setPrompt(s); unfold(s); };
  const refold = () => prompt.trim() && unfold(prompt.trim());
  const setStateVal = (id, val) => setPrimState(s => ({ ...s, [id]: val }));

  const decompose = async () => {
    if (decomposing || !tree) return;
    setDecomposing(true);
    setDecomposeError(null);
    try {
      const filtered = {};
      for (const [k, v] of Object.entries(primState)) {
        if (v === null || v === false) continue;
        filtered[k] = v;
      }
      const result = await apiDecompose({ model, prompt: prompt.trim(), intent, primState: filtered });
      setPlanSummary(result.summary || "");
      setBriefs(result.briefs || []);
    } catch (err) {
      console.error("decompose error:", err);
      if (err instanceof ApiError && err.status === 401) {
        onKeyInvalid && onKeyInvalid();
        setDecomposeError("invalid api key — re-enter in settings");
      } else if (err instanceof ApiError && err.code === "parse_failed") {
        if (err.stopReason === "max_tokens") {
          setDecomposeError("model response was truncated (hit max_tokens). try a smaller/more focused intent or a model with higher output limits.");
        } else {
          setDecomposeError(`model did not return parseable JSON. raw: ${(err.raw || "").slice(0, 160)}`);
        }
      } else if (err instanceof ApiError && err.code === "upstream_error") {
        setDecomposeError(`upstream ${err.status} — ${(err.detail || "").slice(0, 200) || "anthropic returned an error"}`);
      } else {
        setDecomposeError(err.message || "failed to decompose");
      }
    } finally {
      setDecomposing(false);
    }
  };

  const copyAllBriefs = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify({ summary: planSummary, briefs }, null, 2));
      setAllCopied(true);
      setTimeout(() => setAllCopied(false), 1200);
    } catch (err) {
      console.error("clipboard error:", err);
    }
  };

  const treeLines = tree
    ? flattenTree({ label: intent || tree.label || "intent", children: tree.children || [] })
    : [];

  useEffect(() => {
    if (inputRef.current && !tree && hasKey && levelIndex === 0) inputRef.current.focus();
  }, [tree, hasKey, levelIndex]);

  const promptDisabled = !hasKey || loading;
  const isRoot = levelIndex === 0;
  const sectionNum = String(levelIndex + 2).padStart(2, "0");

  return (
    <>
      {!isRoot && <div className="level-divider"></div>}
      <div className="section">
        <div className="sec-num">{sectionNum}</div>
        <div>
          {!isRoot && breadcrumb && breadcrumb.length > 0 && (
            <div className="breadcrumb">
              {breadcrumb.map((step, i) => (
                <span key={i}>
                  {i < breadcrumb.length - 1 ? (
                    <>
                      <button className="breadcrumb-step" onClick={() => onBreadcrumbClick && onBreadcrumbClick(step.scrollTo)}>{step.label}</button>
                      <span className="breadcrumb-sep">▸</span>
                    </>
                  ) : (
                    <span className="breadcrumb-current">{step.label}</span>
                  )}
                </span>
              ))}
            </div>
          )}

          <span className="label">prompt</span>
          {isRoot && !hasKey && (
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
          {isRoot && (
            <div className="suggestions">
              <span className="sug-label">$ try</span>
              {SUGGESTIONS.map((s, i) => (
                <span key={s}>
                  <button className="sug-chip" onClick={() => useSuggestion(s)} disabled={loading || !hasKey}>{s}</button>
                  {i < SUGGESTIONS.length - 1 && <span className="sug-sep">·</span>}
                </span>
              ))}
            </div>
          )}
          {error && <div className="err">{error}</div>}

          {tree && (
            <>
              {intent && (
                <div className="intent-line" style={{marginTop: 18}}>
                  <span style={{color: '#888'}}>intent</span>
                  <span className="arrow">→</span>
                  <span>{intent}</span>
                </div>
              )}
              {summary && <div className="intent-summary">{summary}</div>}

              <div className="toolbar">
                <button className="tool-btn" onClick={refold} disabled={loading}>refold</button>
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

              <div className="decompose-area">
                <span className="label">decompose into agent briefs</span>
                <button
                  className={`decompose-btn${decomposing ? " loading" : ""}`}
                  onClick={decompose}
                  disabled={decomposing}>
                  {decomposing ? <span className="loader">decomposing</span> : "decompose  →"}
                </button>
                {decomposeError && <div className="err">{decomposeError}</div>}
                {planSummary && <div className="plan-summary">{planSummary}</div>}
                {briefs.length > 0 && (
                  <>
                    <div className="briefs">
                      {briefs.map((b) => (
                        <BriefCard
                          key={b.id}
                          brief={b}
                          alreadyUnfolded={unfoldedBriefIds.has(`${levelIndex}:${b.id}`)}
                          onUnfold={(brief) => onUnfoldBrief && onUnfoldBrief(levelIndex, brief)}
                        />
                      ))}
                    </div>
                    <div className="briefs-copy-all">
                      <button className="tool-btn" onClick={copyAllBriefs}>{allCopied ? "copied" : "copy all briefs"}</button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
