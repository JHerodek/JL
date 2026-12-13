/**
 * Abre as fotos da área +18 uma vez cada. Um id já pedido (em andamento ou com falha) não é
 * baixado de novo, mesmo que a lista mude; depois de `dispose`, nenhum resultado é aplicado.
 */
export interface PhotoRequest<P> {
  id: string;
  photo: P;
}

export interface PhotoLoaderDeps<P extends { mediaId: string }> {
  download(mediaId: string): Promise<Uint8Array>;
  open(photo: P, ciphertext: Uint8Array): Promise<string>;
  onOpened(id: string, uri: string): void;
  onFailed(id: string): void;
}

export interface PhotoLoader<P> {
  request(photos: ReadonlyArray<PhotoRequest<P>>): void;
  dispose(): void;
}

export function createPhotoLoader<P extends { mediaId: string }>(
  deps: PhotoLoaderDeps<P>,
): PhotoLoader<P> {
  /** Ids já pedidos: em andamento, abertos ou com falha. */
  const requested = new Set<string>();
  let active = true;

  return {
    request(photos) {
      for (const { id, photo } of photos) {
        if (!active || requested.has(id)) {
          continue;
        }
        requested.add(id);
        deps
          .download(photo.mediaId)
          .then((ciphertext) => deps.open(photo, ciphertext))
          .then((uri) => {
            if (active) {
              deps.onOpened(id, uri);
            }
          })
          .catch(() => {
            if (active) {
              deps.onFailed(id);
            }
          });
      }
    },
    dispose() {
      active = false;
    },
  };
}
