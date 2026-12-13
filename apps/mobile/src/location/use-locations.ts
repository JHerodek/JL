import { useEffect, useState } from 'react';
import { SOCKET_EVENTS } from '@lj/shared';

import { openRealtime } from '../chat/realtime';
import { API_URL } from '../config';
import {
  applyLocationPaused,
  applyLocationState,
  applyLocationUpdate,
  type PositionsState,
} from './map-positions';

/**
 * Posições do casal ao vivo, pelo socket: a foto inicial (`location:state`) e cada atualização
 * (`location:update`). Não guarda histórico: só a última de cada pessoa.
 */
export function useLocations(token: string | undefined): PositionsState {
  const [state, setState] = useState<PositionsState>({});

  useEffect(() => {
    if (!token) {
      setState({});
      return;
    }
    const socket = openRealtime(API_URL(), token);
    socket.on(SOCKET_EVENTS.locationState, (payload) => setState(applyLocationState(payload)));
    socket.on(SOCKET_EVENTS.locationUpdate, (payload) =>
      setState((current) => applyLocationUpdate(current, payload)),
    );
    // Também chega ao próprio aparelho quando a pausa veio de outra conexão da mesma pessoa.
    socket.on(SOCKET_EVENTS.locationPaused, (payload) =>
      setState((current) => applyLocationPaused(current, payload)),
    );
    return () => socket.disconnect();
  }, [token]);

  return state;
}
