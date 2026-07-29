interface SkeletonProps {
  className?: string;
  lines?: number;
}

// `lines` > 1 renders a stack of independent pulsing blocks instead of one.
export function Skeleton({ className = 'h-4 w-full', lines }: SkeletonProps) {
  if (lines && lines > 1) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando">
        {Array.from({ length: lines }, (_, index) => (
          <div key={index} className={`animate-pulse rounded bg-surface-2 ${className}`} />
        ))}
      </div>
    );
  }

  return (
    <div
      className={`animate-pulse rounded bg-surface-2 ${className}`}
      role="status"
      aria-label="Cargando"
    />
  );
}
