import { useEffect } from "react";
import IntroDiagram from "./IntroDiagram.jsx";

export default function Intro({ onDone }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <div className="intro-overlay" role="dialog" aria-label="welcome to intent.tool">
      <div className="intro-mast">
        <span className="mast-dot">●</span>
        <span className="mast-title">intent.tool</span>
      </div>

      <div className="intro-content">
        <IntroDiagram />

        <div className="intro-step-labels" aria-hidden="true">
          <span className="step-label sl-1">prompt</span>
          <span className="step-label-sep">·</span>
          <span className="step-label sl-2">intent</span>
          <span className="step-label-sep">·</span>
          <span className="step-label sl-3">ui</span>
          <span className="step-label-sep">·</span>
          <span className="step-label sl-4">briefs</span>
        </div>

        <p className="intro-tagline">state what you want, fill in the shape, get the agent plan</p>

        <div className="intro-actions">
          <button className="unfold-btn" onClick={onDone}>start →</button>
          <button className="tool-btn" onClick={onDone}>skip</button>
        </div>
      </div>
    </div>
  );
}
