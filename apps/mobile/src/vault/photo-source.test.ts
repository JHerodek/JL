import { withPhotoBytes, type PhotoSourceDeps } from './photo-source';

function fakeDeps(overrides: Partial<PhotoSourceDeps> = {}) {
  const removed: string[] = [];
  const deps: PhotoSourceDeps = {
    readBytes: async () => new Uint8Array([1, 2, 3]),
    remove: async (uri) => {
      removed.push(uri);
    },
    ...overrides,
  };
  return { deps, removed };
}

describe('foto do seletor na área +18', () => {
  it('apaga a cópia do cache depois de usar os bytes', async () => {
    const { deps, removed } = fakeDeps();

    const length = await withPhotoBytes(
      'file:///cache/foto.jpg',
      deps,
      async (bytes) => bytes.length,
    );

    expect(length).toBe(3);
    expect(removed).toEqual(['file:///cache/foto.jpg']);
  });

  it('apaga mesmo quando a cifra falha', async () => {
    const { deps, removed } = fakeDeps();

    await expect(
      withPhotoBytes('file:///cache/foto.jpg', deps, async () => {
        throw new Error('falha de cifra');
      }),
    ).rejects.toThrow('falha de cifra');
    expect(removed).toEqual(['file:///cache/foto.jpg']);
  });

  it('apagar que falha não derruba o envio e registra um aviso técnico, sem a URI', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { deps } = fakeDeps({
      remove: async () => {
        throw new Error('sem permissão');
      },
    });

    try {
      await expect(
        withPhotoBytes('file:///cache/foto-secreta.jpg', deps, async () => 'ok'),
      ).resolves.toBe('ok');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith('vault temp file cleanup failed');
      expect(JSON.stringify(warn.mock.calls)).not.toContain('foto-secreta');
    } finally {
      warn.mockRestore();
    }
  });
});
