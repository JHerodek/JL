import type { Server as HttpServer } from 'node:http';

import { Server, type Socket } from 'socket.io';
import type { Database } from 'better-sqlite3';
import {
  SOCKET_EVENTS,
  clearDrawingPayloadSchema,
  listChangeSchema,
  locationPausePayloadSchema,
  locationUpdatePayloadSchema,
  moodUpdatePayloadSchema,
  markMessageReadPayloadSchema,
  sendDrawingStrokesPayloadSchema,
  sendMessagePayloadSchema,
  sendVaultMessagePayloadSchema,
  sosPositionPayloadSchema,
  sosResolvePayloadSchema,
} from '@lj/shared';

import { authenticateToken, type AuthContext } from '../auth/auth.js';
import { AppError } from '../auth/errors.js';
import { markMessageRead, sendMessage, type MessageOptions } from '../messages/messages.js';
import { notifyPartner, notifyPartnerSilently, type PushKind } from '../push/notify.js';
import { sendVaultMessage } from '../vault/vault.js';
import { addStrokes, clearDrawing, listStrokes } from '../drawing/drawing.js';
import { clearLocation, listLocations, saveLocation } from '../location/location.js';
import { applyListChange, listItems } from '../lists/lists.js';
import { listMoods, saveMood } from '../mood/mood.js';
import {
  activeAlertOf,
  activeAlertsOfPartner,
  resolveSos,
  triggerSos,
  updateSosLocation,
} from '../sos/sos.js';
import type { PushSender } from '../push/fcm.js';

declare module 'socket.io' {
  interface SocketData {
    auth: AuthContext;
  }
}

export interface GatewayOptions extends MessageOptions {
  db: Database;
  /** Avisa a outra pessoa quando chega mensagem. Opcional: sem ele, não há push. */
  push?: PushSender;
  /** Espera antes do aviso silencioso do desenho, para juntar traços seguidos (padrão 3 s). */
  drawingPushDelayMs?: number;
  /** Erros inesperados vão para cá, sem conteúdo de mensagem. */
  logError?: (message: string, error: unknown) => void;
}

/** Qualquer schema com safeParse (zod, por exemplo). */
interface Parser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
}

type Ack = (response: { data: unknown } | { error: { code: string; message: string } }) => void;

/** Sala do casal: as duas pessoas entram na mesma sala e os eventos são repassados nela. */
export function coupleRoom(coupleId: string): string {
  return `couple:${coupleId}`;
}

/** Sala de uma pessoa: reúne todos os aparelhos dela. Usada para não repassar SOS a quem disparou. */
export function userRoom(userId: string): string {
  return `user:${userId}`;
}

/**
 * Anexa o gateway Socket.IO ao servidor HTTP. Toda conexão precisa de `auth.token`
 * válido no handshake; sem ele, a conexão é recusada.
 */
export function attachGateway(httpServer: HttpServer, options: GatewayOptions): Server {
  const { db, logError = () => undefined } = options;
  // Avisos silenciosos do desenho, um por casal e autor: traços seguidos viram um aviso só.
  const pendingDrawingPush = new Map<string, ReturnType<typeof setTimeout>>();
  function scheduleDrawingPush(coupleId: string, senderId: string): void {
    const sender = options.push;
    const sendSilent = sender?.sendSilent;
    if (!sender || !sendSilent) {
      return;
    }
    const key = `${coupleId}:${senderId}`;
    if (pendingDrawingPush.has(key)) {
      return;
    }
    const timer = setTimeout(() => {
      pendingDrawingPush.delete(key);
      void notifyPartnerSilently({
        db,
        sender: { ...sender, sendSilent },
        coupleId,
        senderId,
        data: { kind: 'drawing' },
        logError: (message) => logError(message, undefined),
      }).catch((error: unknown) => logError('falha ao montar aviso silencioso', error));
    }, options.drawingPushDelayMs ?? 3000);
    pendingDrawingPush.set(key, timer);
  }

  const io = new Server(httpServer, { serveClient: false });

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth?.token;
    const auth = typeof token === 'string' ? authenticateToken(db, token) : undefined;
    if (!auth) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    socket.data.auth = auth;
    void socket.join(coupleRoom(auth.coupleId));
    void socket.join(userRoom(auth.userId));
    next();
  });

  io.on('connection', (socket) => {
    // Quem conecta (ou reconecta) recebe o desenho atual do casal.
    socket.emit(SOCKET_EVENTS.drawingState, {
      strokes: listStrokes(db, { coupleId: socket.data.auth.coupleId }),
    });
    socket.emit(SOCKET_EVENTS.locationState, {
      locations: listLocations(db, { coupleId: socket.data.auth.coupleId }),
    });
    socket.emit(SOCKET_EVENTS.listState, listItems(db, { coupleId: socket.data.auth.coupleId }));
    socket.emit(SOCKET_EVENTS.moodState, listMoods(db, { coupleId: socket.data.auth.coupleId }));

    // Estado do SOS do parceiro: quem conecta recebe os alertas ativos, mesmo com a lista vazia,
    // para o app encerrar um alarme que ficou tocando durante uma queda de conexão.
    socket.emit(SOCKET_EVENTS.sosState, {
      alerts: activeAlertsOfPartner(db, {
        coupleId: socket.data.auth.coupleId,
        userId: socket.data.auth.userId,
      }),
    });

    socket.on(SOCKET_EVENTS.locationUpdate, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        locationUpdatePayloadSchema,
        payload,
        (data, auth) => {
          const entry = saveLocation(db, {
            coupleId: auth.coupleId,
            userId: auth.userId,
            payload: data,
            now: options.now(),
          });
          socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.locationUpdate, entry);
          return entry;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.locationPause, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        locationPausePayloadSchema,
        payload,
        (_data, auth) => {
          clearLocation(db, { userId: auth.userId });
          socket
            .to(coupleRoom(auth.coupleId))
            .emit(SOCKET_EVENTS.locationPaused, { userId: auth.userId });
          return { paused: true };
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.sosTrigger, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sosPositionPayloadSchema,
        payload,
        (data, auth) => {
          const result = triggerSos(db, {
            coupleId: auth.coupleId,
            userId: auth.userId,
            payload: data,
            now: options.now(),
          });
          const room = socket.to(coupleRoom(auth.coupleId)).except(userRoom(auth.userId));
          if (result.created) {
            room.emit(SOCKET_EVENTS.sosTrigger, result.alert);
            if (options.push) {
              // Aviso de emergência: texto fixo, sem quem enviou nem coordenadas.
              void notifyPartner({
                db,
                sender: options.push,
                coupleId: auth.coupleId,
                senderId: auth.userId,
                senderName: auth.name,
                kind: 'text',
                body: SOS_PUSH_BODY,
                channelId: SOS_PUSH_CHANNEL,
                logError: (message) => logError(message, undefined),
              }).catch((error: unknown) => logError('falha ao montar notificação push', error));
            }
          } else {
            room.emit(SOCKET_EVENTS.sosLocation, result.alert);
          }
          return result.alert;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.sosLocation, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sosPositionPayloadSchema,
        payload,
        (data, auth) => {
          const alert = updateSosLocation(db, {
            userId: auth.userId,
            payload: data,
            now: options.now(),
          });
          socket
            .to(coupleRoom(auth.coupleId))
            .except(userRoom(auth.userId))
            .emit(SOCKET_EVENTS.sosLocation, alert);
          return alert;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.sosResolve, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sosResolvePayloadSchema,
        payload,
        (_data, auth) => {
          const result = resolveSos(db, { userId: auth.userId, now: options.now() });
          // Só repassa ao parceiro quando este pedido encerrou o alerta. Repetido ou sem alerta: confirma.
          if (result?.changed) {
            socket
              .to(coupleRoom(auth.coupleId))
              .except(userRoom(auth.userId))
              .emit(SOCKET_EVENTS.sosResolve, result.alert);
          }
          // Confirmado quando, depois da chamada, a pessoa não tem alerta ativo. Assim, reenvio
          // depois de um ack perdido não parece falha.
          return { resolved: activeAlertOf(db, auth.userId) === undefined };
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.moodUpdate, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        moodUpdatePayloadSchema,
        payload,
        (data, auth) => {
          const entry = saveMood(db, {
            coupleId: auth.coupleId,
            userId: auth.userId,
            mood: data.mood,
            now: options.now(),
          });
          socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.moodUpdate, entry);
          return entry;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.listItemUpdated, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        listChangeSchema,
        payload,
        (data, auth) => {
          const item = applyListChange(db, {
            coupleId: auth.coupleId,
            userId: auth.userId,
            change: data,
            now: options.now(),
          });
          socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.listItemUpdated, item);
          return item;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.messageNew, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sendMessagePayloadSchema,
        payload,
        (data, auth) => {
          const result = sendMessage(
            db,
            {
              id: data.id,
              text: data.text,
              mediaId: data.mediaId,
              coupleId: auth.coupleId,
              senderId: auth.userId,
            },
            options,
          );
          if (result.created) {
            socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.messageNew, result.message);
            if (options.push) {
              void notifyPartner({
                db,
                sender: options.push,
                coupleId: auth.coupleId,
                senderId: auth.userId,
                senderName: auth.name,
                kind: pushKindOf(result.message.mediaKind),
                logError: (message) => logError(message, undefined),
              }).catch((error: unknown) => logError('falha ao montar notificação push', error));
            }
          }
          return result.message;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.messageRead, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        markMessageReadPayloadSchema,
        payload,
        (data, auth) => {
          const result = markMessageRead(
            db,
            { messageId: data.messageId, readerId: auth.userId, coupleId: auth.coupleId },
            options,
          );
          if (result.changed) {
            socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.messageRead, result.message);
          }
          return result.message;
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.drawingStroke, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sendDrawingStrokesPayloadSchema,
        payload,
        (data, auth) => {
          const added = addStrokes(db, {
            coupleId: auth.coupleId,
            senderId: auth.userId,
            strokes: data.strokes,
            now: options.now(),
          });
          if (added.length > 0) {
            socket
              .to(coupleRoom(auth.coupleId))
              .emit(SOCKET_EVENTS.drawingStroke, { strokes: added });
          }
          if (added.length > 0) {
            scheduleDrawingPush(auth.coupleId, auth.userId);
          }
          return { saved: added.length };
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.drawingClear, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        clearDrawingPayloadSchema,
        payload,
        (data, auth) => {
          clearDrawing(db, { coupleId: auth.coupleId });
          scheduleDrawingPush(auth.coupleId, auth.userId);
          socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.drawingClear, { id: data.id });
          return { cleared: true };
        },
        logError,
      );
    });

    socket.on(SOCKET_EVENTS.vaultNew, (payload: unknown, ack?: unknown) => {
      handle(
        socket,
        ack,
        sendVaultMessagePayloadSchema,
        payload,
        (data, auth) => {
          const result = sendVaultMessage(
            db,
            {
              id: data.id,
              envelope: data.envelope,
              coupleId: auth.coupleId,
              senderId: auth.userId,
            },
            options,
          );
          if (result.created) {
            socket.to(coupleRoom(auth.coupleId)).emit(SOCKET_EVENTS.vaultNew, result.message);
            if (options.push) {
              // Aviso genérico: o tipo "text" diz só "enviou uma mensagem", sem indicar a área.
              void notifyPartner({
                db,
                sender: options.push,
                coupleId: auth.coupleId,
                senderId: auth.userId,
                senderName: auth.name,
                kind: 'text',
                logError: (message) => logError(message, undefined),
              }).catch((error: unknown) => logError('falha ao montar notificação push', error));
            }
          }
          return result.message;
        },
        logError,
      );
    });
  });

  return io;
}

/** Texto do aviso de SOS. Fixo: não mostra quem enviou nem a posição. */
const SOS_PUSH_BODY = 'Alerta de SOS: seu parceiro precisa de você.';
/** Canal de alarme do app (criado no aparelho, com permissão para tocar no Não Perturbe). */
const SOS_PUSH_CHANNEL = 'sos-alarm';

/** Tipo do aviso: texto quando não há mídia. */
function pushKindOf(mediaKind: 'image' | 'audio' | 'video' | null): PushKind {
  return mediaKind ?? 'text';
}

/**
 * Valida o payload, executa a ação e responde o ack. Erros viram `{ error }` no ack,
 * sem derrubar a conexão nem vazar detalhes internos.
 */
function handle<T>(
  socket: Socket,
  ack: unknown,
  schema: Parser<T>,
  payload: unknown,
  action: (data: T, auth: AuthContext) => unknown,
  logError: (message: string, error: unknown) => void,
): void {
  const respond: Ack = (response) => {
    if (typeof ack === 'function') {
      (ack as Ack)(response);
    }
  };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    respond({ error: { code: 'VALIDATION_ERROR', message: 'Dados inválidos.' } });
    return;
  }

  try {
    respond({ data: action(parsed.data, socket.data.auth) });
  } catch (error) {
    if (error instanceof AppError) {
      respond({ error: { code: error.code, message: error.message } });
      return;
    }
    logError('erro inesperado em evento de tempo real', error);
    respond({ error: { code: 'INTERNAL_ERROR', message: 'Erro interno do servidor.' } });
  }
}
