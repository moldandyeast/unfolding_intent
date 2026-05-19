import { useEffect, useState } from "react";
import { getKey, setKey, clearKey } from "./storage.js";
import { getModels, ApiError } from "./api.js";

export default function Settings({ model, onModelChange, onKeyChange, onClose }) {
  const [keyInput, setKeyInput] = useState(getKey());
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadModels = async () => {
    if (!getKey()) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getModels();
      setModels(list);
      if (!model && list.length > 0) {
        const defaultModel = list.find(m => m.id.startsWith("claude-sonnet-4")) || list[0];
        onModelChange(defaultModel.id);
      }
    } catch (err) {
      console.error("models error:", err);
      if (err instanceof ApiError && err.status === 401) {
        clearKey();
        setKeyInput("");
        onKeyChange("");
        setError("invalid api key — try again");
      } else {
        setError(err.message || "failed to load models");
      }
      setModels([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (getKey()) loadModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setKey(keyInput);
    const saved = getKey();
    onKeyChange(saved);
    if (saved) await loadModels();
  };

  const clear = () => {
    clearKey();
    setKeyInput("");
    setModels([]);
    onKeyChange("");
    onModelChange("");
    setError(null);
  };

  return (
    <div className="section" style={{borderBottom: "1px solid #2a2a2a"}}>
      <div className="sec-num">⚙</div>
      <div>
        <span className="label">api key</span>
        <div style={{display: "flex", gap: 6, marginBottom: 12, alignItems: "center"}}>
          <input
            className="p-input"
            type={showKey ? "text" : "password"}
            value={keyInput}
            placeholder="sk-ant-..."
            onChange={e => setKeyInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") save(); }}
            style={{flex: 1}}
          />
          <button className="tool-btn" onClick={() => setShowKey(s => !s)}>{showKey ? "hide" : "show"}</button>
          <button className="tool-btn" onClick={save}>save</button>
          <button className="tool-btn" onClick={clear}>clear key</button>
        </div>

        <span className="label">model</span>
        <div style={{marginBottom: 12}}>
          {loading && <span className="prompt-hint">loading models…</span>}
          {!loading && models.length === 0 && !error && (
            <span className="prompt-hint">{getKey() ? "no claude 4.x models available for this key" : "save a key to load models"}</span>
          )}
          {!loading && models.length > 0 && (
            <select
              className="p-input"
              value={model}
              onChange={e => onModelChange(e.target.value)}
              style={{width: "100%"}}>
              {models.map(m => (
                <option key={m.id} value={m.id}>{m.display_name} ({m.id})</option>
              ))}
            </select>
          )}
        </div>

        {error && <div className="err" style={{marginBottom: 10}}>{error}</div>}

        <div style={{display: "flex", gap: 6, alignItems: "center", justifyContent: "space-between"}}>
          <span className="prompt-hint">
            {getKey() ? `● connected · ${model || "no model"} · ${models.length} models` : "○ no key"}
          </span>
          <button className="tool-btn" onClick={onClose}>close</button>
        </div>
      </div>
    </div>
  );
}
