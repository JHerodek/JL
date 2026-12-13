import { File, Paths } from 'expo-file-system';

import type { PrivateFileSink } from './private-files';

/** No aparelho: arquivos no cache do app, que o sistema não indexa nem copia para a galeria. */
export const devicePrivateFileSink: PrivateFileSink = {
  async write(name, bytes) {
    const file = new File(Paths.cache, name);
    if (file.exists) {
      file.delete();
    }
    file.create();
    await file.write(bytes);
    return file.uri;
  },
  async remove(uri) {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  },
};
