const mockDeleted: string[] = [];

// A API antiga (deleteAsync do pacote principal) falha em runtime no SDK 54+. O aparelho usa a nova.
jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    exists = true;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  },
  deleteAsync: () => {
    throw new Error('deleteAsync não deve ser usado');
  },
}));

import { devicePhotoSource } from './photo-source.device';

describe('remoção da cópia temporária no aparelho', () => {
  it('apaga o arquivo do cache pela API nova, sem usar deleteAsync', async () => {
    mockDeleted.length = 0;

    await devicePhotoSource.remove('file:///cache/foto.jpg');

    expect(mockDeleted).toEqual(['file:///cache/foto.jpg']);
  });
});
