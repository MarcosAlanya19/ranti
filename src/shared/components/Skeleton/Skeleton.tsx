interface SkeletonProps {
  className?: string;
  lines?: number;
}

// Presentational loading placeholder — no data, no logic. `lines` renders a
// stack of independent pulsing blocks (e.g. paragraph/list placeholders);
// omit it for a single block (e.g. an avatar or button placeholder).
export function Skeleton({ className = 'h-4 w-full', lines }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando">
        {Array.from({ length: lines }, (_, index) => (
          <div key={index} className={`animate-pulse rounded bg-slate-200 ${className}`} />
        ))}
      </div>
    );
  }

  return (
    <div
      className={`animate-pulse rounded bg-slate-200 ${className}`}
      role="status"
      aria-label="Cargando"
    />
  );
}
