import { useState } from "react";
import IntentLevel from "./IntentLevel.jsx";
import Settings from "./Settings.jsx";
import Intro from "./Intro.jsx";
import { getKey } from "./storage.js";
import { getIntroSeen, markIntroSeen } from "./intro-storage.js";

let nextLevelId = 1;

export default function App() {
  const [model, setModel] = useState("");
  const [hasKey, setHasKey] = useState(() => !!getKey());
  const [settingsOpen, setSettingsOpen] = useState(() => !getKey());
  const [showIntro, setShowIntro] = useState(() => !getIntroSeen());
  const [levels, setLevels] = useState([
    { id: 0, initialIntent: "", breadcrumb: [], fromBriefKey: null },
  ]);

  const handleKeyInvalid = () => {
    setHasKey(false);
    setSettingsOpen(true);
  };

  const handleIntroDone = () => {
    markIntroSeen();
    setShowIntro(false);
  };

  const handleReplayIntro = () => {
    setShowIntro(true);
  };

  const handleUnfoldBrief = (parentLevelIndex, brief) => {
    const parent = levels[parentLevelIndex];
    if (!parent) return;
    const briefKey = `${parentLevelIndex}:${brief.id}`;
    const alreadyExists = levels.some((l) => l.fromBriefKey === briefKey);
    if (alreadyExists) {
      document.getElementById(`level-${briefKey}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const parentChain = parentLevelIndex === 0
      ? [{ label: "top", scrollTo: "level-root" }]
      : parent.breadcrumb;
    const newBreadcrumb = [
      ...parentChain,
      { label: brief.name, scrollTo: `level-${briefKey}` },
    ];
    setLevels((prev) => [
      ...prev,
      {
        id: nextLevelId++,
        initialIntent: brief.intent_text || "",
        breadcrumb: newBreadcrumb,
        fromBriefKey: briefKey,
      },
    ]);
  };

  const unfoldedBriefIds = new Set(
    levels.filter((l) => l.fromBriefKey).map((l) => l.fromBriefKey)
  );

  const handleBreadcrumbClick = (scrollTo) => {
    document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <div className="swiss">
        <div className="container">
          <div className="mast">
            <div className="mast-left">
              <span className="mast-dot">●</span>
              <span className="mast-title">intent.tool</span>
            </div>
            <div style={{display: "flex", gap: 10, alignItems: "center"}}>
              <span className="mast-meta">{model || "no model"}</span>
              <button className="tool-btn" onClick={handleReplayIntro}>show intro</button>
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

          {levels.map((level, idx) => (
            <div key={level.id} id={`level-${level.fromBriefKey || "root"}`}>
              <IntentLevel
                levelIndex={idx}
                initialIntent={level.initialIntent}
                model={model}
                hasKey={hasKey}
                breadcrumb={level.breadcrumb}
                onBreadcrumbClick={handleBreadcrumbClick}
                onUnfoldBrief={handleUnfoldBrief}
                unfoldedBriefIds={unfoldedBriefIds}
                onKeyInvalid={handleKeyInvalid}
              />
            </div>
          ))}

          <div className="statusbar">
            <span className="left">{hasKey ? "● connected" : "○ no key"}</span>
            <span>{levels.length} {levels.length === 1 ? "level" : "levels"} · {model || "no model"}</span>
          </div>
        </div>
      </div>

      {showIntro && <Intro onDone={handleIntroDone} />}
    </>
  );
}
