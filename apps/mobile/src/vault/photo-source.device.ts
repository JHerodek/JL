import { File } from 'expo-file-system';

import type { PhotoSourceDeps } from './photo-source';

/**
 * Dependências reais no aparelho: leitura pelo fetch do RN e remoção pela API nova do
 * expo-file-system (`deleteAsync` do pacote principal falha em runtime desde o SDK 54).
 */
export const devicePhotoSource: PhotoSourceDeps = {
  readBytes: async (uri) => new Uint8Array(await (await fetch(uri)).arrayBuffer()),
  remove: async (uri) => {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  },
};
