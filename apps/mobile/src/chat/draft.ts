import { MESSAGE_TEXT_MAX_LENGTH } from '@lj/shared';

/** Limite do campo de texto: o mesmo do servidor, para não digitar o que seria recusado. */
export const COMPOSER_MAX_LENGTH = MESSAGE_TEXT_MAX_LENGTH;

/**
 * Texto que sobra no rascunho depois de tentar enviar `sent`. Só limpa se a mensagem entrou na
 * fila; se não, o texto digitado continua no campo. Se o usuário digitou mais durante o envio,
 * esse trecho novo fica.
 */
export function draftAfterSend(current: string, sent: string, enqueued: boolean): string {
  if (!enqueued) {
    return current;
  }
  return current === sent ? '' : current;
}
