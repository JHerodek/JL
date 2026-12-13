import { createPhotoLoader } from './photo-loader';

interface FakePhoto {
  mediaId: string;
}

/** Download falso: cada chamada fica pendente até o teste resolver ou rejeitar. */
function fakeDownloads() {
  const pending = new Map<
    string,
    { resolve(bytes: Uint8Array): void; reject(error: Error): void }
  >();
  const download = jest.fn(
    (mediaId: string) =>
      new Promise<Uint8Array>((resolve, reject) => {
        pending.set(mediaId, { resolve, reject });
      }),
  );
  return { download, pending };
}

function setup() {
  const { download, pending } = fakeDownloads();
  const onOpened = jest.fn();
  const onFailed = jest.fn();
  const loader = createPhotoLoader<FakePhoto>({
    download,
    open: async (photo, ciphertext) => `uri:${photo.mediaId}:${ciphertext.length}`,
    onOpened,
    onFailed,
  });
  const photos = ['a', 'b', 'c'].map((id) => ({ id, photo: { mediaId: `m-${id}` } }));
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { loader, download, pending, onOpened, onFailed, photos, flush };
}

describe('photo-loader: cada foto baixa uma vez', () => {
  it('3 fotos geram exatamente 3 downloads, mesmo com novos pedidos enquanto baixam', async () => {
    const { loader, download, photos } = setup();

    loader.request(photos);
    loader.request(photos);
    loader.request(photos);

    expect(download).toHaveBeenCalledTimes(3);
  });

  it('as fotos terminando uma a uma não disparam downloads de novo', async () => {
    const { loader, download, pending, photos, flush } = setup();
    loader.request(photos);

    for (const id of ['m-a', 'm-b', 'm-c']) {
      pending.get(id)?.resolve(new Uint8Array([1, 2]));
      await flush();
      loader.request(photos);
    }

    expect(download).toHaveBeenCalledTimes(3);
  });

  it('a foto aberta chega ao callback com a URI produzida por open', async () => {
    const { loader, pending, onOpened, photos, flush } = setup();
    loader.request(photos);

    pending.get('m-a')?.resolve(new Uint8Array([9, 9, 9]));
    await flush();

    expect(onOpened).toHaveBeenCalledWith('a', 'uri:m-a:3');
  });

  it('foto que falha não é baixada de novo e avisa uma vez', async () => {
    const { loader, download, pending, onFailed, photos, flush } = setup();
    loader.request(photos);

    pending.get('m-b')?.reject(new Error('rede'));
    await flush();
    loader.request(photos);
    loader.request(photos);

    expect(download.mock.calls.filter(([id]) => id === 'm-b')).toHaveLength(1);
    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(onFailed).toHaveBeenCalledWith('b');
  });

  it('depois de dispose, o resultado de um download pendente é ignorado', async () => {
    const { loader, pending, onOpened, photos, flush } = setup();
    loader.request(photos);

    loader.dispose();
    pending.get('m-a')?.resolve(new Uint8Array([1]));
    await flush();

    expect(onOpened).not.toHaveBeenCalled();
  });

  it('depois de dispose, não inicia downloads novos', () => {
    const { loader, download, photos } = setup();

    loader.dispose();
    loader.request(photos);

    expect(download).not.toHaveBeenCalled();
  });
});
