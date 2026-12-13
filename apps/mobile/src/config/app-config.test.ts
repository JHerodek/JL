import appConfig from '../../app.config';

type Context = Parameters<typeof appConfig>[0];

function build(): ReturnType<typeof appConfig> {
  return appConfig({ config: {} } as unknown as Context);
}

function mapsPlugin(plugins: unknown[]): unknown {
  return plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'react-native-maps');
}

describe('app.config: chave do Google Maps no Android', () => {
  const original = process.env.GOOGLE_MAPS_ANDROID_API_KEY;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.GOOGLE_MAPS_ANDROID_API_KEY;
    } else {
      process.env.GOOGLE_MAPS_ANDROID_API_KEY = original;
    }
    jest.restoreAllMocks();
  });

  it('passa a chave ao plugin do react-native-maps quando a variável está definida', () => {
    process.env.GOOGLE_MAPS_ANDROID_API_KEY = 'chave-de-teste';
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const plugins = build().plugins ?? [];

    expect(mapsPlugin(plugins)).toEqual([
      'react-native-maps',
      { androidGoogleMapsApiKey: 'chave-de-teste' },
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('sem a variável, avisa no build e não passa chave ao plugin', () => {
    delete process.env.GOOGLE_MAPS_ANDROID_API_KEY;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    const plugins = build().plugins ?? [];

    expect(mapsPlugin(plugins)).toEqual(['react-native-maps', {}]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('GOOGLE_MAPS_ANDROID_API_KEY'));
  });
});

describe('app.config: permissões Android', () => {
  it('declara o acesso ao Não Perturbe, para o alarme de SOS furar o modo', () => {
    const config = build();

    expect(config.android?.permissions).toContain('android.permission.ACCESS_NOTIFICATION_POLICY');
  });

  it('mantém o plugin do expo-location, que acrescenta as próprias permissões', () => {
    const plugins = build().plugins ?? [];

    expect(plugins.some((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-location')).toBe(
      true,
    );
  });
});
