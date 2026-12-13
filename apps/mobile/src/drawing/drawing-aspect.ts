import AsyncStorage from '@react-native-async-storage/async-storage';

import { normalizeAspect } from './drawing-push';

/** Chave da proporção da tela de desenho, lida pela tarefa em segundo plano (F4-T04). */
const KEY = 'lj.drawing.aspect.v1';

/** Guarda a proporção (largura / altura) da tela de desenho. */
export async function saveDrawingAspect(aspect: number): Promise<void> {
  await AsyncStorage.setItem(KEY, String(normalizeAspect(aspect)));
}

/** Proporção salva, ou undefined se a tela de desenho nunca foi aberta. */
export async function readDrawingAspect(): Promise<number | undefined> {
  const raw = await AsyncStorage.getItem(KEY);
  if (raw === null) {
    return undefined;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
