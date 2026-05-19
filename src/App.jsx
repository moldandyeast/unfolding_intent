import { useState } from "react";
import IntentLevel from "./IntentLevel.jsx";
import Settings from "./Settings.jsx";
import { getKey } from "./storage.js";

export default function App() {
  const [model, setModel] = useState("");
  const [hasKey, setHasKey] = useState(() => !!getKey());
  const [settingsOpen, setSettingsOpen] = useState(() => !getKey());

  const handleKeyInvalid = () => {
    setHasKey(false);
    setSettingsOpen(true);
  };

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
            <h1>prompt → tree → <span className="red">ui</span> → <span className="red">briefs</span></h1>
            <div>
              <p className="dek">A prompt becomes an intent. The intent unfolds into a tree of UI primitives you can fill in. The filled context decomposes into agent briefs — each itself an intent that can be unfolded again. Recursion all the way down.</p>
            </div>
          </div>
        </div>

        <IntentLevel
          levelIndex={0}
          initialIntent=""
          model={model}
          hasKey={hasKey}
          breadcrumb={[]}
          onUnfoldBrief={() => { /* wired in next task */ }}
          unfoldedBriefIds={new Set()}
          onKeyInvalid={handleKeyInvalid}
        />

        <div className="statusbar">
          <span className="left">{hasKey ? "● connected" : "○ no key"}</span>
          <span>{model ? model : "no model"}</span>
        </div>
      </div>
    </div>
  );
}
