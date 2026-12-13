import { useEffect } from 'react';
import { SOCKET_EVENTS } from '@lj/shared';

import { openRealtime } from '../chat/realtime';
import { API_URL } from '../config';
import { receiveSosEvent } from './incoming-store';

/**
 * Recebe os eventos de SOS do parceiro enquanto o app está aberto: o disparo, a posição nova e
 * o "Estou bem". Com o app fechado, o aviso chega pelo push de alarme (F5-T06, limite no PR).
 */
export function useSosReceiver(token: string | undefined): void {
  useEffect(() => {
    if (!token) {
      return;
    }
    const socket = openRealtime(API_URL(), token);
    socket.on(SOCKET_EVENTS.sosTrigger, (payload) => receiveSosEvent('trigger', payload));
    socket.on(SOCKET_EVENTS.sosLocation, (payload) => receiveSosEvent('location', payload));
    socket.on(SOCKET_EVENTS.sosResolve, (payload) => receiveSosEvent('resolve', payload));
    return () => socket.disconnect();
  }, [token]);
}
