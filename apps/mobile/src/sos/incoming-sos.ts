import { sosAlertSchema, sosStatePayloadSchema, type SosAlert } from '@lj/shared';

/** Eventos de SOS do parceiro: `state` é a lista de alertas ativos ao conectar (`sos:state`). */
export type IncomingSosEvent = 'trigger' | 'location' | 'resolve' | 'state';

/** SOS recebido do parceiro. `ringing`: alerta ativo; `updates` conta as posições novas depois do disparo. */
export type IncomingSos =
  | { status: 'none' }
  | { status: 'ringing'; alert: SosAlert; updates: number }
  | { status: 'ended'; alert: SosAlert };

/** O que a tela mostra: nenhum alerta, ativo, com posição atualizada ou encerrado. */
export type AlertScreenState = 'none' | 'active' | 'updated' | 'ended';

export const NO_INCOMING: IncomingSos = { status: 'none' };

/** Alerta válido de outra pessoa. Payload fora do formato ou do próprio usuário devolve undefined. */
function alertFromPartner(payload: unknown, ownUserId: string): SosAlert | undefined {
  const parsed = sosAlertSchema.safeParse(payload);
  if (!parsed.success || parsed.data.userId === ownUserId) {
    return undefined;
  }
  return parsed.data;
}

/**
 * Aplica um evento do parceiro (`sos:trigger`, `sos:location`, `sos:resolve`) ao estado.
 * Payload fora do formato é ignorado, assim como alerta de quem usa o aparelho (`ownUserId`):
 * quem dispara não recebe o próprio alarme. Encerramento só vale para o alerta que está na tela.
 */
export function applyIncomingSos(
  state: IncomingSos,
  event: IncomingSosEvent,
  payload: unknown,
  ownUserId: string,
): IncomingSos {
  if (event === 'state') {
    return applyPartnerState(state, payload, ownUserId);
  }

  const alert = alertFromPartner(payload, ownUserId);
  if (!alert) {
    return state;
  }

  if (event === 'trigger') {
    if (alert.status !== 'active') {
      return state;
    }
    return { status: 'ringing', alert, updates: 0 };
  }

  if (event === 'location') {
    if (alert.status !== 'active') {
      return state;
    }
    if (state.status === 'ringing' && state.alert.id === alert.id) {
      return { status: 'ringing', alert, updates: state.updates + 1 };
    }
    if (state.status === 'none') {
      // Alerta que chegou sem o disparo (conexão nova no meio do SOS): passa a valer assim mesmo.
      return { status: 'ringing', alert, updates: 0 };
    }
    return state;
  }

  if (alert.status !== 'resolved') {
    return state;
  }
  if (state.status !== 'none' && state.alert.id === alert.id) {
    return { status: 'ended', alert };
  }
  return state;
}

/**
 * Lista de alertas ativos do parceiro, enviada ao conectar. Se a tela mostra um alarme que não está
 * mais na lista, ele foi encerrado durante a queda; se não há alarme na tela e a lista tem um, ele
 * passa a tocar. Alertas do próprio usuário são ignorados.
 */
function applyPartnerState(state: IncomingSos, payload: unknown, ownUserId: string): IncomingSos {
  const parsed = sosStatePayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return state;
  }
  const partnerAlerts = parsed.data.alerts.filter(
    (alert) => alert.userId !== ownUserId && alert.status === 'active',
  );

  if (state.status === 'ringing') {
    const stillActive = partnerAlerts.some((alert) => alert.id === state.alert.id);
    return stillActive ? state : { status: 'ended', alert: { ...state.alert, status: 'resolved' } };
  }
  if (state.status === 'none') {
    const [first] = partnerAlerts;
    return first ? { status: 'ringing', alert: first, updates: 0 } : state;
  }
  return state;
}

/** Estado da tela a partir do alerta recebido. */
export function alertScreenStateOf(state: IncomingSos): AlertScreenState {
  if (state.status === 'none') {
    return 'none';
  }
  if (state.status === 'ended') {
    return 'ended';
  }
  return state.updates > 0 ? 'updated' : 'active';
}
