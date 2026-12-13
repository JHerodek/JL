/**
 * Arquivos temporários da área +18 (privacy.md): só no cache privado do app, nunca na galeria.
 * Quem cria um arquivo guarda o endereço aqui, e `clear` apaga tudo ao sair da área.
 */
export interface PrivateFileSink {
  /** Grava os bytes com esse nome e devolve o endereço do arquivo. */
  write(name: string, bytes: Uint8Array): Promise<string>;
  remove(uri: string): Promise<void>;
  /** Apaga a pasta inteira de temporários, inclusive restos de sessões que não chegaram a limpar. */
  wipeAll(): Promise<void>;
}

export interface PrivateFiles {
  save(name: string, bytes: Uint8Array): Promise<string>;
  /** Apaga tudo que foi salvo. Falha de um arquivo não impede os outros. */
  clear(): Promise<void>;
  /** Quantos arquivos ainda estão registrados (para teste e diagnóstico). */
  count(): number;
}

export function createPrivateFiles(sink: PrivateFileSink): PrivateFiles {
  const uris = new Set<string>();
  return {
    async save(name, bytes) {
      const uri = await sink.write(name, bytes);
      uris.add(uri);
      return uri;
    },
    async clear() {
      const pending = [...uris];
      uris.clear();
      await Promise.all(pending.map((uri) => sink.remove(uri).catch(() => undefined)));
      await sink.wipeAll().catch(() => undefined);
    },
    count: () => uris.size,
  };
}
