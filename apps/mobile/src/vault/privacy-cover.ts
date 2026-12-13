import type { AppStateStatus } from 'react-native';

/**
 * Cobertura da área +18 quando o app sai do primeiro plano (privacy.md). Enquanto a área não
 * está ativa, a tela mostra só o fundo, para que nada apareça numa captura de tela do sistema.
 * FLAG_SECURE já impede o preview nos recentes; esta cobertura cobre o intervalo até o bloqueio.
 */
export function shouldCover(state: AppStateStatus): boolean {
  return state !== 'active';
}
