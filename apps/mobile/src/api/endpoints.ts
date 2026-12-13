import {
  agendaResponseSchema,
  appointmentSchema,
  datesResponseSchema,
  specialDateSchema,
  joinPairingResponseSchema,
  listMessagesResponseSchema,
  meResponseSchema,
  startPairingResponseSchema,
  type AgendaResponse,
  type Appointment,
  type AppointmentRequest,
  type DatesResponse,
  type JoinPairingRequest,
  type SpecialDate,
  type SpecialDateRequest,
  type ListMessagesResponse,
  type MeResponse,
  type StartPairingResponse,
  type JoinPairingResponse,
  type StartPairingRequest,
} from '@lj/shared';

import type { ApiClient } from './client';

/** Chamadas REST do app, tipadas com os esquemas de @lj/shared. */
export function createEndpoints(client: ApiClient) {
  return {
    startPairing(body: StartPairingRequest): Promise<StartPairingResponse> {
      return client.request('/api/v1/pairing/start', {
        method: 'POST',
        body,
        auth: false,
        parser: startPairingResponseSchema,
      });
    },

    joinPairing(body: JoinPairingRequest): Promise<JoinPairingResponse> {
      return client.request('/api/v1/pairing/join', {
        method: 'POST',
        body,
        auth: false,
        parser: joinPairingResponseSchema,
      });
    },

    me(): Promise<MeResponse> {
      return client.request('/api/v1/me', { parser: meResponseSchema });
    },

    /** Guarda o token de push do aparelho (resposta 204, sem corpo). */
    savePushToken(token: string): Promise<void> {
      return client.request('/api/v1/devices/push-token', {
        method: 'PUT',
        body: { token },
        parser: { parse: () => undefined },
      });
    },

    /** Apaga o token de push deste aparelho, ao sair (resposta 204, sem corpo). */
    deletePushToken(): Promise<void> {
      return client.request('/api/v1/devices/push-token', {
        method: 'DELETE',
        parser: { parse: () => undefined },
      });
    },

    /** Compromissos do casal, do mais próximo (F6-T04). */
    listAppointments(): Promise<AgendaResponse> {
      return client.request('/api/v1/agenda', { parser: agendaResponseSchema });
    },

    addAppointment(body: AppointmentRequest): Promise<Appointment> {
      return client.request('/api/v1/agenda', { method: 'POST', body, parser: appointmentSchema });
    },

    deleteAppointment(id: string): Promise<void> {
      return client.request(`/api/v1/agenda/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        parser: { parse: () => undefined },
      });
    },

    /** Dia de início e datas especiais do casal (F6-T01). */
    getDates(): Promise<DatesResponse> {
      return client.request('/api/v1/dates', { parser: datesResponseSchema });
    },

    setStartDate(startedOn: string): Promise<void> {
      return client.request('/api/v1/dates/start', {
        method: 'PUT',
        body: { startedOn },
        parser: { parse: () => undefined },
      });
    },

    addSpecialDate(body: SpecialDateRequest): Promise<SpecialDate> {
      return client.request('/api/v1/dates/special', {
        method: 'POST',
        body,
        parser: specialDateSchema,
      });
    },

    deleteSpecialDate(id: string): Promise<void> {
      return client.request(`/api/v1/dates/special/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        parser: { parse: () => undefined },
      });
    },

    listMessages(query: {
      after?: string;
      before?: string;
      limit?: number;
    }): Promise<ListMessagesResponse> {
      return client.request('/api/v1/messages', {
        query,
        parser: listMessagesResponseSchema,
      });
    },
  };
}

export type Endpoints = ReturnType<typeof createEndpoints>;
