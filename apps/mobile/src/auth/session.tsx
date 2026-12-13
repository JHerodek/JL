import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { createApiClient } from '../api/client';
import { syncReminders } from '../agenda/reminders';
import { deviceReminderScheduler } from '../agenda/device-scheduler';
import { createEndpoints, type Endpoints } from '../api/endpoints';
import { API_URL } from '../config';
import { pauseSharing } from '../location/location-sharing';
import { closeSosConnection } from '../sos/sos-device';
import { clearSession, readSession, writeSession, type Session } from './session-store';
import { runSignOut } from './sign-out';

export type SessionStatus = 'loading' | 'signed-out' | 'signed-in';

interface SessionContextValue {
  status: SessionStatus;
  session: Session | null;
  api: Endpoints;
  /** Completa o pareamento: busca quem é o token e grava a sessão. */
  signInWithToken(token: string): Promise<void>;
  signOut(): Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

function endpointsFor(getToken: () => Promise<string | null>): Endpoints {
  return createEndpoints(createApiClient({ baseUrl: API_URL(), getToken }));
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let active = true;
    void readSession().then((stored) => {
      if (!active) {
        return;
      }
      setSession(stored);
      setStatus(stored ? 'signed-in' : 'signed-out');
    });
    return () => {
      active = false;
    };
  }, []);

  const api = useMemo(() => endpointsFor(async () => session?.token ?? null), [session]);

  const signInWithToken = useCallback(async (token: string) => {
    const me = await endpointsFor(async () => token).me();
    const next: Session = { token, userId: me.userId, coupleId: me.coupleId, name: me.name };
    await writeSession(next);
    setSession(next);
    setStatus('signed-in');
  }, []);

  const signOut = useCallback(async () => {
    closeSosConnection();
    await runSignOut({
      deletePushToken: () => api.deletePushToken(),
      stopLocationSharing: () => pauseSharing(),
      cancelReminders: () =>
        syncReminders([], Date.now(), deviceReminderScheduler).then(() => undefined),
      clearSession,
    });
    setSession(null);
    setStatus('signed-out');
  }, [api]);

  const value = useMemo(
    () => ({ status, session, api, signInWithToken, signOut }),
    [status, session, api, signInWithToken, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession precisa estar dentro de SessionProvider');
  }
  return value;
}
