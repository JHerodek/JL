import { VIDEO_MAX_DURATION_MS, checkVideo } from './video-rules';

describe('checkVideo', () => {
  it('aceita vídeo mp4 dentro de 60 s e do tamanho permitido', () => {
    expect(checkVideo({ mimeType: 'video/mp4', durationMs: 30_000, sizeBytes: 5_000_000 })).toEqual(
      { kind: 'ok' },
    );
  });

  it('aceita o limite exato de duração', () => {
    expect(checkVideo({ mimeType: 'video/mp4', durationMs: VIDEO_MAX_DURATION_MS })).toEqual({
      kind: 'ok',
    });
  });

  it('recusa vídeo com mais de 60 s', () => {
    expect(checkVideo({ mimeType: 'video/mp4', durationMs: VIDEO_MAX_DURATION_MS + 1 })).toEqual({
      kind: 'too_long',
    });
  });

  it('recusa vídeo acima de 50 MB', () => {
    expect(checkVideo({ mimeType: 'video/mp4', sizeBytes: 50 * 1024 * 1024 + 1 })).toEqual({
      kind: 'too_large',
    });
  });

  it('recusa tipo que não é vídeo aceito', () => {
    expect(checkVideo({ mimeType: 'image/jpeg', durationMs: 1000 })).toEqual({
      kind: 'unsupported',
    });
  });

  it('sem duração ou tamanho informados, deixa a conferência com o servidor', () => {
    expect(checkVideo({ mimeType: 'video/webm', durationMs: null, sizeBytes: undefined })).toEqual({
      kind: 'ok',
    });
  });
});
