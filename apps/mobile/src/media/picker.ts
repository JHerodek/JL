import * as ImagePicker from 'expo-image-picker';

import type { LocalMedia } from '../outbox/outbox';
import { checkVideo } from './video-rules';

/** Formatos de foto aceitos pelo servidor (packages/shared, MEDIA_MIME_TYPES). */
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Qualidade da foto ao escolher ou tirar: mantém o arquivo longe do limite de 10 MB. */
const PHOTO_QUALITY = 0.8;

/** Duração máxima que a câmera do sistema grava (segundos), igual ao limite do app. */
const VIDEO_MAX_SECONDS = 60;

export type PickResult =
  | { kind: 'picked'; media: LocalMedia }
  /** Usuário cancelou: nada a fazer. */
  | { kind: 'cancelled' }
  /** Permissão negada. */
  | { kind: 'denied' }
  /** Formato que o servidor não aceita. */
  | { kind: 'unsupported' }
  | { kind: 'too_long' }
  | { kind: 'too_large' };

/** Abre a galeria e devolve a foto escolhida. */
export async function pickPhotoFromLibrary(): Promise<PickResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
    allowsMultipleSelection: false,
  });
  return fromPhotoResult(result);
}

/** Pede permissão da câmera e tira uma foto. */
export async function takePhoto(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return { kind: 'denied' };
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
  });
  return fromPhotoResult(result);
}

/**
 * Grava um vídeo com a câmera do sistema, com limite de 60 s. Sem compressão no app
 * (decisão de F2-T04: o seletor só controla qualidade no iOS).
 */
export async function recordVideo(): Promise<PickResult> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return { kind: 'denied' };
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['videos'],
    videoMaxDuration: VIDEO_MAX_SECONDS,
  });
  if (result.canceled) {
    return { kind: 'cancelled' };
  }
  const asset = result.assets[0];
  if (!asset) {
    return { kind: 'cancelled' };
  }
  const mimeType = asset.mimeType ?? 'video/mp4';
  const check = checkVideo({
    mimeType,
    durationMs: asset.duration ?? null,
    sizeBytes: asset.fileSize ?? null,
  });
  if (check.kind === 'too_long') {
    return { kind: 'too_long' };
  }
  if (check.kind === 'too_large') {
    return { kind: 'too_large' };
  }
  if (check.kind === 'unsupported') {
    return { kind: 'unsupported' };
  }
  return {
    kind: 'picked',
    media: {
      uri: asset.uri,
      mimeType,
      name: asset.fileName ?? 'video.mp4',
    },
  };
}

function fromPhotoResult(result: ImagePicker.ImagePickerResult): PickResult {
  if (result.canceled) {
    return { kind: 'cancelled' };
  }
  const asset = result.assets[0];
  if (!asset) {
    return { kind: 'cancelled' };
  }
  const mimeType = asset.mimeType ?? '';
  if (!ACCEPTED_IMAGE_TYPES.has(mimeType)) {
    return { kind: 'unsupported' };
  }
  return {
    kind: 'picked',
    media: {
      uri: asset.uri,
      mimeType,
      name: asset.fileName ?? `foto.${mimeType.split('/')[1] ?? 'jpg'}`,
    },
  };
}
