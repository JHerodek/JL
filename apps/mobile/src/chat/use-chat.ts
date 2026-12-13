import { useEffect, useState, useSyncExternalStore } from 'react';

import { createApiClient } from '../api/client';
import { createEndpoints } from '../api/endpoints';
import { API_URL } from '../config';
import { useSession } from '../auth/session';
import { localFileExists } from '../media/local-file';
import { uploadMedia } from '../media/upload';
import { Outbox, type LocalMedia } from '../outbox/outbox';
import { createOutboxStorage } from '../outbox/storage';
import { newId } from '../lib/uuid';
import { ChatController, type ChatState } from './chat-controller';
import { openRealtime, sendOverSocket } from './realtime';

const EMPTY_STATE: ChatState = {
  messages: [],
  pending: [],
  status: 'connecting',
  hasOlder: false,
  loadingOlder: false,
};

export interface ChatHandle {
  state: ChatState;
  /** `true` quando a mensagem entrou na fila; `false` se o chat ainda não está pronto. */
  send(text: string): Promise<boolean>;
  sendMedia(media: LocalMedia, caption?: string): Promise<void>;
  /** Carrega a página de mensagens anteriores (ao subir a lista). */
  loadOlder(): Promise<void>;
}

/**
 * Liga a tela ao controlador do chat: abre o socket, carrega a fila e o histórico,
 * e reconecta sozinho. O socket só abre dentro do efeito (e fecha ao sair da tela).
 */
export function useChat(): ChatHandle {
  const { session } = useSession();
  const token = session?.token ?? null;
  const userId = session?.userId ?? null;
  const [controller, setController] = useState<ChatController | null>(null);

  useEffect(() => {
    if (!token || !userId) {
      return;
    }
    const baseUrl = API_URL();
    const socket = openRealtime(baseUrl, token);
    const endpoints = createEndpoints(createApiClient({ baseUrl, getToken: async () => token }));
    const outbox = new Outbox({
      store: createOutboxStorage(userId),
      send: (item) =>
        sendOverSocket(
          socket,
          item,
          (media) => uploadMedia({ baseUrl, token, media }),
          localFileExists,
        ),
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
      if (!controller) {
        return false;
      }
      await controller.send(text);
      return true;
    },
    sendMedia: async (media: LocalMedia, caption?: string) => {
      await controller?.sendMedia(media, caption);
    },
    loadOlder: async () => {
      await controller?.loadOlder();
    },
  };
}
