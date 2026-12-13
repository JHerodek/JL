/** Passos de "Sair". Cada um é isolado: uma falha não impede os seguintes. */
export interface SignOutSteps {
  /** Apaga o token de push deste aparelho, enquanto a sessão ainda autoriza a chamada. */
  deletePushToken(): Promise<void>;
  /** Para a localização em segundo plano (e deixa a pausa registrada). */
  stopLocationSharing(): Promise<void>;
  /** Cancela os lembretes da agenda agendados neste aparelho. */
  cancelReminders(): Promise<void>;
  /** Apaga a sessão guardada. Sempre o último passo. */
  clearSession(): Promise<void>;
}

const ORDER: ReadonlyArray<{ name: string; step: keyof SignOutSteps }> = [
  { name: 'push token removal failed', step: 'deletePushToken' },
  { name: 'location stop failed', step: 'stopLocationSharing' },
  { name: 'reminder cleanup failed', step: 'cancelReminders' },
  { name: 'session clear failed', step: 'clearSession' },
];

/**
 * Executa "Sair" na ordem certa. O log recebe só o nome da falha, nunca a URI, o token
 * nem o conteúdo de compromissos.
 */
export async function runSignOut(
  steps: SignOutSteps,
  log: (message: string) => void = (message) => console.warn(message),
): Promise<void> {
  for (const { name, step } of ORDER) {
    try {
      await steps[step]();
    } catch {
      log(`sign-out: ${name}`);
    }
  }
}
