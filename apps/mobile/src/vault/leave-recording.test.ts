import { discardOnLeave } from './leave-recording';

describe('saída da área com gravação de áudio em andamento', () => {
  it('sem gravação ativa, não para nem apaga nada', async () => {
    const discard = jest.fn(async () => 'file:///cache/x.m4a');
    const remove = jest.fn(async () => undefined);

    await discardOnLeave(false, discard, remove);

    expect(discard).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('com gravação ativa, para o gravador e apaga o arquivo parcial', async () => {
    const discard = jest.fn(async () => 'file:///cache/parcial.m4a');
    const remove = jest.fn(async () => undefined);

    await discardOnLeave(true, discard, remove);

    expect(discard).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('file:///cache/parcial.m4a');
  });

  it('se o gravador não devolver arquivo, não tenta apagar', async () => {
    const remove = jest.fn(async () => undefined);
    await discardOnLeave(true, async () => undefined, remove);
    expect(remove).not.toHaveBeenCalled();
  });

  it('falha ao apagar não lança erro', async () => {
    await expect(
      discardOnLeave(
        true,
        async () => 'file:///cache/parcial.m4a',
        async () => {
          throw new Error('sumiu');
        },
      ),
    ).resolves.toBeUndefined();
  });
});
