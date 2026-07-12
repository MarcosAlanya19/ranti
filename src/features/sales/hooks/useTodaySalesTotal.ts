import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { startOfTodayIso } from '@/shared/datetime';
import { mapTodaySalesTotalRow, todaySalesTotalQuery } from '../repository';

export function useTodaySalesTotal(): number {
  const { profile } = useAuth();
  const { sql, parameters } = todaySalesTotalQuery(profile?.branchUuid ?? '', startOfTodayIso());
  const { data } = useQuery(sql, parameters);
  return data.map(mapTodaySalesTotalRow)[0] ?? 0;
}
