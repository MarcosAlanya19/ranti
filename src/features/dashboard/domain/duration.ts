const SECONDS_PER_MINUTE = 60;

// OE.3's "tiempo promedio de registro de venta" display, e.g. "1 min 32 s" / "45 s".
export function formatSeconds(seconds: number): string {
  if (seconds < 0) {
    throw new Error(`Seconds must be non-negative, got ${seconds}`);
  }

  const totalSeconds = Math.round(seconds);
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const remainingSeconds = totalSeconds % SECONDS_PER_MINUTE;

  return minutes === 0 ? `${remainingSeconds} s` : `${minutes} min ${remainingSeconds} s`;
}
