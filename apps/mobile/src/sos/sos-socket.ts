import type { RealtimeSocket } from '../chat/realtime';

export interface SosSocketConnection {
  /** Socket para o token atual. Se o token mudou (ex.: saiu e pareou de novo), troca o socket. */
  forToken(token: string): RealtimeSocket;
  /** Desconecta o socket atual, se houver. O próximo uso abre outro. */
  close(): void;
}

/**
 * Conexão do SOS. O socket é criado com um token e guardado junto dele: quando a sessão muda, o
 * socket antigo (com token que o servidor já recusa) é desconectado e outro é aberto.
 */
export function createSosSocket(open: (token: string) => RealtimeSocket): SosSocketConnection {
  let current: { token: string; socket: RealtimeSocket } | undefined;

  return {
    forToken(token) {
      if (current && current.token === token) {
        return current.socket;
      }
      current?.socket.disconnect();
      const socket = open(token);
      current = { token, socket };
      return socket;
    },
    close() {
      current?.socket.disconnect();
      current = undefined;
    },
  };
}
