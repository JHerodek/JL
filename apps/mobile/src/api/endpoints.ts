import {
  joinPairingResponseSchema,
  listMessagesResponseSchema,
  meResponseSchema,
  startPairingResponseSchema,
  type JoinPairingRequest,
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

    listMessages(query: { after?: string; limit?: number }): Promise<ListMessagesResponse> {
      return client.request('/api/v1/messages', {
        query,
        parser: listMessagesResponseSchema,
      });
    },
  };
}

export type Endpoints = ReturnType<typeof createEndpoints>;
