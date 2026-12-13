import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SOCKET_EVENTS,
  listItemSchema,
  listStateSchema,
  socketAckSchema,
  type ListChange,
} from '@lj/shared';

import { openRealtime, type RealtimeSocket } from '../chat/realtime';
import { API_URL } from '../config';
import { applyServerItem, type ListsState } from './lists-model';

/**
 * Listas do casal pelo socket: a foto inicial (`list:state`), as mudanças do parceiro e o
 * envio das suas. Cada envio espera o ack do servidor antes de atualizar a tela.
 */
export function useLists(token: string | undefined) {
  const [items, setItems] = useState<ListsState>({});
  const socketRef = useRef<RealtimeSocket | undefined>(undefined);

  useEffect(() => {
    if (!token) {
      setItems({});
      return;
    }
    const socket = openRealtime(API_URL(), token);
    socketRef.current = socket;
    socket.on(SOCKET_EVENTS.listState, (payload) => {
      const parsed = listStateSchema.safeParse(payload);
      if (parsed.success) {
        setItems(
          parsed.data.items.reduce<ListsState>((acc, item) => applyServerItem(acc, item), {}),
        );
      }
    });
    socket.on(SOCKET_EVENTS.listItemUpdated, (payload) => {
      const parsed = listItemSchema.safeParse(payload);
      if (parsed.success) {
        setItems((current) => applyServerItem(current, parsed.data));
      }
    });
    return () => {
      socketRef.current = undefined;
      socket.disconnect();
    };
  }, [token]);

  /** Envia uma mudança. Devolve false se o servidor não confirmou (sem conexão, por exemplo). */
  const send = useCallback(async (change: ListChange): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) {
      return false;
    }
    try {
      const ack = socketAckSchema.parse(
        await socket.emitWithAck(SOCKET_EVENTS.listItemUpdated, change),
      );
      if (!('data' in ack)) {
        return false;
      }
      const parsed = listItemSchema.safeParse(ack.data);
      if (parsed.success) {
        setItems((current) => applyServerItem(current, parsed.data));
      }
      return parsed.success;
    } catch {
      return false;
    }
  }, []);

  return { items, send };
}
