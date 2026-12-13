import * as ImagePicker from 'expo-image-picker';

import type { LocalMedia } from '../outbox/outbox';

/** Formatos de foto aceitos pelo servidor (packages/shared, MEDIA_MIME_TYPES). */
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Qualidade da foto ao escolher ou tirar: mantém o arquivo longe do limite de 10 MB. */
const PHOTO_QUALITY = 0.8;

export type PickResult =
  | { kind: 'picked'; media: LocalMedia }
  /** Usuário cancelou: nada a fazer. */
  | { kind: 'cancelled' }
  /** Permissão negada ou formato que o servidor não aceita. */
  | { kind: 'denied' }
  | { kind: 'unsupported' };

/** Abre a galeria e devolve a foto escolhida. */
export async function pickPhotoFromLibrary(): Promise<PickResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: PHOTO_QUALITY,
    allowsMultipleSelection: false,
  });
  return fromAssetResult(result);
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
  return fromAssetResult(result);
}

function fromAssetResult(result: ImagePicker.ImagePickerResult): PickResult {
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
