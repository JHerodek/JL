import { Directory, File, Paths } from 'expo-file-system';

import type { PrivateFileSink } from './private-files';

/**
 * Pasta própria dos temporários da área +18, dentro do cache do app: o sistema não indexa nem
 * copia o cache para a galeria. Ela é apagada inteira ao abrir e ao fechar a área.
 */
const vaultDir = () => new Directory(Paths.cache, 'lj-vault');

/** No aparelho: arquivos decifrados ficam só nessa pasta privada do cache. */
export const devicePrivateFileSink: PrivateFileSink = {
  async write(name, bytes) {
    const dir = vaultDir();
    if (!dir.exists) {
      dir.create({ intermediates: true, idempotent: true });
    }
    const file = new File(dir, name);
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
  async wipeAll() {
    const dir = vaultDir();
    if (dir.exists) {
      dir.delete();
    }
  },
};
