import { useEffect, useState, useSyncExternalStore } from 'react';

import { createApiClient } from '../api/client';
import { createEndpoints } from '../api/endpoints';
import { API_URL } from '../config';
import { useSession } from '../auth/session';
import { Outbox } from '../outbox/outbox';
import { createOutboxStorage } from '../outbox/storage';
import { newId } from '../lib/uuid';
import { ChatController, type ChatState } from './chat-controller';
import { openRealtime, sendOverSocket } from './realtime';

const EMPTY_STATE: ChatState = { messages: [], pending: [], status: 'connecting' };

/**
 * Liga a tela ao controlador do chat: abre o socket, carrega a fila e o histórico,
 * e reconecta sozinho. O socket só abre dentro do efeito (e fecha ao sair da tela).
 */
export function useChat(): { state: ChatState; send(text: string): Promise<void> } {
  const { session } = useSession();
  const token = session?.token ?? null;
  const userId = session?.userId ?? null;
  const [controller, setController] = useState<ChatController | null>(null);

  useEffect(() => {
    if (!token || !userId) {
      return;
    }
    const socket = openRealtime(API_URL(), token);
    const endpoints = createEndpoints(
      createApiClient({ baseUrl: API_URL(), getToken: async () => token }),
    );
    const outbox = new Outbox({
      store: createOutboxStorage(userId),
      send: (item) => sendOverSocket(socket, item),
      newId,
    });
    const next = new ChatController({
      userId,
      socket,
      outbox,
      listMessages: (query) => endpoints.listMessages(query),
    });

    setController(next);
    void next.start();
    return () => {
      next.stop();
      setController(null);
    };
  }, [token, userId]);

  const state = useSyncExternalStore(
    (listener) => (controller ? controller.subscribe(listener) : () => undefined),
    () => (controller ? controller.getState() : EMPTY_STATE),
    () => EMPTY_STATE,
  );

  return {
    state,
    send: async (text: string) => {
      await controller?.send(text);
    },
  };
}
