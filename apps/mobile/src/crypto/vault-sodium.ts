import sodium from 'react-native-libsodium';

import type { SodiumCore } from './cipher';

/** Libsodium do app, depois de pronto. Só o app importa este arquivo (os testes usam libsodium-wrappers). */
export async function loadSodium(): Promise<SodiumCore> {
  await sodium.ready;
  return sodium as unknown as SodiumCore;
}
