import { sosAlertSchema, type SosAlert } from '@lj/shared';

/** SOS recebido do parceiro. `ringing`: alerta ativo; `updates` conta as posições novas depois do disparo. */
export type IncomingSos =
  | { status: 'none' }
  | { status: 'ringing'; alert: SosAlert; updates: number }
  | { status: 'ended'; alert: SosAlert };

/** O que a tela mostra: nenhum alerta, ativo, com posição atualizada ou encerrado. */
export type AlertScreenState = 'none' | 'active' | 'updated' | 'ended';

export const NO_INCOMING: IncomingSos = { status: 'none' };

/**
 * Aplica um evento do parceiro (`sos:trigger`, `sos:location`, `sos:resolve`) ao estado.
 * Payload fora do formato é ignorado. Encerramento só vale para o alerta que está na tela.
 */
export function applyIncomingSos(
  state: IncomingSos,
  event: 'trigger' | 'location' | 'resolve',
  payload: unknown,
): IncomingSos {
  if (event === 'trigger') {
    const parsed = sosAlertSchema.safeParse(payload);
    if (!parsed.success || parsed.data.status !== 'active') {
      return state;
    }
    return { status: 'ringing', alert: parsed.data, updates: 0 };
  }

  if (event === 'location') {
    const parsed = sosAlertSchema.safeParse(payload);
    if (!parsed.success || parsed.data.status !== 'active') {
      return state;
    }
    if (state.status === 'ringing' && state.alert.id === parsed.data.id) {
      return { status: 'ringing', alert: parsed.data, updates: state.updates + 1 };
    }
    if (state.status === 'none') {
      // Alerta que chegou sem o disparo (conexão nova no meio do SOS): passa a valer assim mesmo.
      return { status: 'ringing', alert: parsed.data, updates: 0 };
    }
    return state;
  }

  const parsed = sosAlertSchema.safeParse(payload);
  if (!parsed.success || parsed.data.status !== 'resolved') {
    return state;
  }
  if (state.status !== 'none' && state.alert.id === parsed.data.id) {
    return { status: 'ended', alert: parsed.data };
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
