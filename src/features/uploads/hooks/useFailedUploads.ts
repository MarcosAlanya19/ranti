import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { useAsyncAction } from '@/shared/hooks';
import { notify } from '@/shared/services/toast';
import type { FailedUpload } from '../domain';
import * as repository from '../repository';

export function useFailedUploads() {
  const { sql, parameters } = repository.failedUploadsQuery();
  const { data, isLoading } = useQuery(sql, parameters);
  const uploads = useMemo(() => data.map(repository.mapFailedUploadRow), [data]);

  // Oldest first and one at a time: a later one may depend on an earlier one (a sale of a
  // batch whose purchase also failed).
  async function retry(selected: FailedUpload[]) {
    let sent = 0;
    for (const upload of selected) {
      const outcome = await repository.retryFailedUpload(upload);
      if (outcome.ok) {
        sent += 1;
      } else if (!outcome.isPermanent) {
        notify.error('No hay conexión con el servidor. Inténtalo más tarde: los datos siguen guardados aquí.');
        return;
      }
    }
    const rejected = selected.length - sent;
    if (sent > 0) notify.success(sent === 1 ? 'Registro enviado.' : `${sent} registros enviados.`);
    if (rejected > 0) {
      notify.error(rejected === 1 ? 'Un registro sigue siendo rechazado.' : `${rejected} registros siguen siendo rechazados.`);
    }
  }

  const { execute: retryUploads, isLoading: isRetrying } = useAsyncAction(retry);
  const { execute: discardUpload, isLoading: isDiscarding } = useAsyncAction(repository.discardFailedUpload);

  return { uploads, isLoading, retryUploads, isRetrying, discardUpload, isDiscarding };
}
