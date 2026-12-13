import { useCallback, useEffect, useRef, useState } from 'react';
import { SOCKET_EVENTS, socketAckSchema, type MoodKey } from '@lj/shared';

import { openRealtime, type RealtimeSocket } from '../chat/realtime';
import { API_URL } from '../config';
import { applyMoodEntry, applyMoodState, type MoodsState } from './mood-model';

/** Humor do casal pelo socket: o estado de quem conecta e as escolhas de cada um. */
export function useMoods(token: string | undefined) {
  const [moods, setMoods] = useState<MoodsState>({});
  const socketRef = useRef<RealtimeSocket | undefined>(undefined);

  useEffect(() => {
    if (!token) {
      setMoods({});
      return;
    }
    const socket = openRealtime(API_URL(), token);
    socketRef.current = socket;
    socket.on(SOCKET_EVENTS.moodState, (payload) => setMoods(applyMoodState(payload)));
    socket.on(SOCKET_EVENTS.moodUpdate, (payload) =>
      setMoods((current) => applyMoodEntry(current, payload)),
    );
    return () => {
      socketRef.current = undefined;
      socket.disconnect();
    };
  }, [token]);

  /** Escolhe o humor (ou `null` para limpar). Devolve false se o servidor não confirmou. */
  const choose = useCallback(async (mood: MoodKey | null): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) {
      return false;
    }
    try {
      const ack = socketAckSchema.parse(
        await socket.emitWithAck(SOCKET_EVENTS.moodUpdate, { mood }),
      );
      if (!('data' in ack)) {
        return false;
      }
      setMoods((current) => applyMoodEntry(current, ack.data));
      return true;
    } catch {
      return false;
    }
  }, []);

  return { moods, choose };
}
