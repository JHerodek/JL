import { File } from 'expo-file-system';

/**
 * Confere se o arquivo da foto ainda está no aparelho. Se sumiu (limpeza do cache, por exemplo),
 * a mensagem não tem como ser enviada. Erro ao consultar conta como "não existe".
 */
export function localFileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}
