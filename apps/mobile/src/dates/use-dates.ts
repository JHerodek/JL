import { useCallback, useEffect, useState } from 'react';
import type { DatesResponse } from '@lj/shared';

import { useSession } from '../auth/session';

/** Datas do casal: carrega do servidor e devolve as ações que mudam a lista. */
export function useDates() {
  const { api } = useSession();
  const [dates, setDates] = useState<DatesResponse | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      setDates(await api.getDates());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [api]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { dates, failed, reload, api };
}
