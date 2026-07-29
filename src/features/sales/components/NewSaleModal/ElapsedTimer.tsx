import { useEffect, useState } from 'react';
import { Text } from '@/shared/components/ui';
import { elapsedSeconds, formatMmSs, nowIso } from '@/shared/datetime';

const TICK_MS = 1000;

interface ElapsedTimerProps {
  startedAt: string;
}

export function ElapsedTimer({ startedAt }: ElapsedTimerProps) {
  const [now, setNow] = useState(() => nowIso());

  useEffect(() => {
    const intervalId = setInterval(() => setNow(nowIso()), TICK_MS);
    return () => clearInterval(intervalId);
  }, []);

  return (
    <Text as="span" variant="label" className="font-mono font-normal tabular-nums text-text-3">
      {formatMmSs(elapsedSeconds(startedAt, now))}
    </Text>
  );
}
