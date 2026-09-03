type EmptyStateProps = {
  eyebrow?: string;
  title: string;
  copy: string;
  hint?: string;
};

export default function EmptyState({
  eyebrow = "Workspace Status",
  title,
  copy,
  hint
}: EmptyStateProps) {
  return (
    <div className="preview-empty empty-state">
      <div className="empty-state-mark" aria-hidden="true">
        <span className="empty-state-ring empty-state-ring-outer" />
        <span className="empty-state-ring empty-state-ring-inner" />
        <span className="empty-state-core" />
      </div>
      <div className="empty-state-copy">
        <p className="card-label">{eyebrow}</p>
        <h5>{title}</h5>
        <p>{copy}</p>
        {hint ? <span className="empty-state-hint">{hint}</span> : null}
      </div>
    </div>
  );
}
