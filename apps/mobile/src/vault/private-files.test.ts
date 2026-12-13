import { createPrivateFiles, type PrivateFileSink } from './private-files';

function fakeSink(wipeFails = false) {
  const removed: string[] = [];
  let wipes = 0;
  const sink: PrivateFileSink = {
    write: async (name) => `file:///cache/lj-vault/${name}`,
    remove: async (uri) => {
      removed.push(uri);
    },
    wipeAll: async () => {
      wipes += 1;
      if (wipeFails) throw new Error('disco cheio');
    },
  };
  return { sink, removed, wipes: () => wipes };
}

describe('arquivos temporários da área +18', () => {
  it('clear apaga os arquivos registrados e a pasta inteira de temporários', async () => {
    const fake = fakeSink();
    const files = createPrivateFiles(fake.sink);
    await files.save('a.m4a', new Uint8Array([1]));

    await files.clear();

    expect(fake.removed).toEqual(['file:///cache/lj-vault/a.m4a']);
    expect(fake.wipes()).toBe(1);
    expect(files.count()).toBe(0);
  });

  it('clear limpa a pasta mesmo sem nenhum arquivo registrado (ex.: restos de outra sessão)', async () => {
    const fake = fakeSink();
    await createPrivateFiles(fake.sink).clear();
    expect(fake.wipes()).toBe(1);
  });

  it('falha ao apagar a pasta não lança erro', async () => {
    const fake = fakeSink(true);
    await expect(createPrivateFiles(fake.sink).clear()).resolves.toBeUndefined();
  });
});
