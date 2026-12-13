/**
 * Lê a foto escolhida no seletor e apaga a cópia do cache logo depois (privacy.md: nada da
 * área fica em cache). A apagada vale mesmo se a leitura ou a cifra falharem.
 */
export interface PhotoSourceDeps {
  readBytes: (uri: string) => Promise<Uint8Array>;
  remove: (uri: string) => Promise<void>;
}

export async function withPhotoBytes<T>(
  uri: string,
  deps: PhotoSourceDeps,
  use: (bytes: Uint8Array) => Promise<T>,
): Promise<T> {
  try {
    const bytes = await deps.readBytes(uri);
    return await use(bytes);
  } finally {
    // Falha ao apagar não interrompe o envio, mas fica registrada (sem a URI nem o conteúdo).
    await deps.remove(uri).catch(() => {
      console.warn('vault temp file cleanup failed');
    });
  }
}
