import { useState } from "react";

export default function BriefCard({ brief, onUnfold, alreadyUnfolded }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(brief, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch (err) {
      console.error("clipboard error:", err);
    }
  };

  return (
    <div className="brief-card">
      <div className="brief-head">
        <div>
          <div className="brief-name">{brief.name}</div>
          <div className="brief-role">{brief.role}</div>
        </div>
        <button className="tool-btn" onClick={copy}>{copied ? "copied" : "copy"}</button>
      </div>

      <div className="brief-field">
        <span className="brief-label">goal</span>
        <span className="brief-value">{brief.goal}</span>
      </div>

      <details className="brief-collapsible">
        <summary>system prompt</summary>
        <pre className="brief-code">{brief.system_prompt}</pre>
      </details>

      <details className="brief-collapsible">
        <summary>user message</summary>
        <pre className="brief-code">{brief.user_message}</pre>
      </details>

      <div className="brief-field">
        <span className="brief-label">required inputs</span>
        <span className="brief-value">{(brief.required_inputs || []).join(", ") || "—"}</span>
      </div>

      <details className="brief-collapsible">
        <summary>expected output schema</summary>
        <pre className="brief-code">{JSON.stringify(brief.expected_output_schema || {}, null, 2)}</pre>
      </details>

      <div className="brief-field">
        <span className="brief-label">tools needed</span>
        <span className="brief-value">{(brief.tools_needed || []).join(", ") || "—"}</span>
      </div>

      <div className="brief-actions">
        <button
          className="tool-btn"
          onClick={() => onUnfold(brief)}
          disabled={alreadyUnfolded}>
          {alreadyUnfolded ? "✓ unfolded below" : "unfold this →"}
        </button>
      </div>
    </div>
  );
}
