import { useQuery } from '@powersync/react';
import { useAuth } from '@/features/auth/hooks';
import { auditsQuery, mapAuditRow } from '../repository';

export function useAudits() {
  const { profile } = useAuth();
  const { sql, parameters } = auditsQuery(profile?.branchUuid ?? '');
  const { data, isLoading } = useQuery(sql, parameters);

  return { audits: data.map(mapAuditRow), isLoading };
}
