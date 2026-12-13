/**
 * Ao desmontar a área com gravação de áudio em andamento: para o gravador e apaga o arquivo
 * parcial, que ficaria no cache sem cifra. Sem gravação ativa, não faz nada.
 */
export async function discardOnLeave(
  recording: boolean,
  discard: () => Promise<string | undefined>,
  remove: (uri: string) => Promise<void>,
): Promise<void> {
  if (!recording) {
    return;
  }
  const partialUri = await discard().catch(() => undefined);
  if (partialUri) {
    await remove(partialUri).catch(() => undefined);
  }
}
