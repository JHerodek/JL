import { deleteAsync } from 'expo-file-system';

import type { PhotoSourceDeps } from './photo-source';

/** Dependências reais no aparelho: leitura pelo fetch do RN e remoção pelo expo-file-system. */
export const devicePhotoSource: PhotoSourceDeps = {
  readBytes: async (uri) => new Uint8Array(await (await fetch(uri)).arrayBuffer()),
  remove: (uri) => deleteAsync(uri, { idempotent: true }),
};
