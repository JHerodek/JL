import { createSosSocket } from './sos-socket';

/** Socket falso com estado mutável; passa como RealtimeSocket onde o código pede. */
interface FakeSocket {
  name: string;
  connected: boolean;
  disconnected: boolean;
  on(event: string, listener: (payload?: unknown) => void): void;
  emitWithAck(event: string, payload: unknown): Promise<unknown>;
  disconnect(): void;
}

function fakeSocket(name: string): FakeSocket {
  const socket: FakeSocket = {
    name,
    connected: true,
    disconnected: false,
    on: () => undefined,
    emitWithAck: async () => undefined,
    disconnect() {
      socket.disconnected = true;
      socket.connected = false;
    },
  };
  return socket;
}

describe('conexão do SOS por token', () => {
  it('reutiliza o mesmo socket enquanto o token não muda', () => {
    const opened: string[] = [];
    const connection = createSosSocket((token) => {
      opened.push(token);
      return fakeSocket(token);
    });

    const first = connection.forToken('token-1');
    const second = connection.forToken('token-1');

    expect(second).toBe(first);
    expect(opened).toEqual(['token-1']);
  });

  it('trocar o token cria um socket novo e desconecta o antigo', () => {
    const sockets: Array<ReturnType<typeof fakeSocket>> = [];
    const connection = createSosSocket((token) => {
      const socket = fakeSocket(token);
      sockets.push(socket);
      return socket;
    });

    const old = connection.forToken('token-antigo');
    const current = connection.forToken('token-novo');

    expect(current).not.toBe(old);
    expect(current).toMatchObject({ name: 'token-novo', disconnected: false });
    expect(sockets[0]).toMatchObject({ name: 'token-antigo', disconnected: true });
  });

  it('close desconecta o socket atual, e o próximo uso abre outro', () => {
    const sockets: Array<ReturnType<typeof fakeSocket>> = [];
    const connection = createSosSocket((token) => {
      const socket = fakeSocket(token);
      sockets.push(socket);
      return socket;
    });

    connection.forToken('token-1');
    connection.close();
    expect(sockets[0]?.disconnected).toBe(true);

    const next = connection.forToken('token-1');
    expect(next).not.toBe(sockets[0]);
    expect(next.connected).toBe(true);
  });

  it('close sem socket aberto não faz nada', () => {
    const connection = createSosSocket(() => fakeSocket('x'));
    expect(() => connection.close()).not.toThrow();
  });
});
