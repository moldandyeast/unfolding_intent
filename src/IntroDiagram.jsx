export default function IntroDiagram() {
  return (
    <div className="intro-diagram" role="img" aria-label="prompt to intent to ui to briefs flow">
      <div className="intro-stage stage-1">
        <div className="stage-title">── prompt ──</div>
        <div className="stage-body stage-body-prompt">
          <div className="prompt-line">
            <span className="prompt-text">plan a weekend trip to Lisbon</span>
            <span className="prompt-cursor">▌</span>
          </div>
        </div>
      </div>
      <div className="intro-arrow arrow-1" aria-hidden="true">→</div>

      <div className="intro-stage stage-2">
        <div className="stage-title">── intent ──</div>
        <div className="stage-body stage-body-intent">
          <div className="intent-text">plan.trip()</div>
        </div>
      </div>
      <div className="intro-arrow arrow-2" aria-hidden="true">→</div>

      <div className="intro-stage stage-3">
        <div className="stage-title">── ui ──</div>
        <div className="stage-body stage-body-ui">
          <div className="ui-line ui-line-1">├─ collect</div>
          <div className="ui-line ui-line-2">│  <span className="ui-chip">[+ city]</span></div>
          <div className="ui-line ui-line-3">└─ pick</div>
          <div className="ui-line ui-line-4">   <span className="ui-radio">◉</span> weekend</div>
        </div>
      </div>
      <div className="intro-arrow arrow-3" aria-hidden="true">→</div>

      <div className="intro-stage stage-4">
        <div className="stage-title">── briefs ──</div>
        <div className="stage-body stage-body-briefs">
          <div className="brief-mock brief-1">· flights</div>
          <div className="brief-mock brief-2">· hotels</div>
          <div className="brief-mock brief-3">· dining</div>
        </div>
      </div>
    </div>
  );
}
