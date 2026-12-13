import { type ConfigPlugin, withAppBuildGradle } from 'expo/config-plugins';

/**
 * Assina o APK release com a keystore do casal em vez da keystore de debug do template.
 *
 * O plugin só escreve no build.gradle o código que lê as variáveis de ambiente na hora do build:
 * caminho da keystore e senhas nunca entram em arquivo (nem no android/ gerado pelo prebuild).
 * Sem as variáveis, qualquer tarefa release falha; o build de debug continua funcionando.
 */

export const RELEASE_SIGNING_ENV = {
  keystorePath: 'LJ_ANDROID_KEYSTORE_PATH',
  keystorePassword: 'LJ_ANDROID_KEYSTORE_PASSWORD',
  keyAlias: 'LJ_ANDROID_KEY_ALIAS',
  keyPassword: 'LJ_ANDROID_KEY_PASSWORD',
} as const;

const MARKER = '// lj-release-signing';

const envNames = Object.values(RELEASE_SIGNING_ENV)
  .map((name) => `'${name}'`)
  .join(', ');

const releaseSigningConfig = `        release {
            ${MARKER}: keystore e senhas vêm do ambiente na hora do build.
            def ljSigningEnv = [${envNames}]
            def ljMissing = ljSigningEnv.findAll { !System.getenv(it) }
            def ljReleaseRequested = gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') }
            if (ljMissing.isEmpty()) {
                def ljKeystore = file(System.getenv('${RELEASE_SIGNING_ENV.keystorePath}'))
                if (!ljKeystore.exists() && ljReleaseRequested) {
                    throw new GradleException("Release keystore not found: \${ljKeystore}")
                }
                storeFile ljKeystore
                storePassword System.getenv('${RELEASE_SIGNING_ENV.keystorePassword}')
                keyAlias System.getenv('${RELEASE_SIGNING_ENV.keyAlias}')
                keyPassword System.getenv('${RELEASE_SIGNING_ENV.keyPassword}')
            } else if (ljReleaseRequested) {
                throw new GradleException("Release signing needs these environment variables: \${ljMissing.join(', ')}")
            }
        }
`;

/** Aplica a assinatura release ao conteúdo do app/build.gradle. Idempotente. */
export function applyReleaseSigning(buildGradle: string): string {
  if (buildGradle.includes(MARKER)) {
    return buildGradle;
  }

  const signingConfigsOpen = /^(\s*)signingConfigs\s*\{\s*\n/m.exec(buildGradle);
  if (!signingConfigsOpen) {
    throw new Error('with-release-signing: signingConfigs block not found in app/build.gradle');
  }
  const insertAt = signingConfigsOpen.index + signingConfigsOpen[0].length;
  let result = buildGradle.slice(0, insertAt) + releaseSigningConfig + buildGradle.slice(insertAt);

  // Troca a assinatura só dentro de buildTypes { release { ... } }.
  const buildTypesAt = result.search(/^\s*buildTypes\s*\{/m);
  const releaseAt =
    buildTypesAt === -1 ? -1 : result.slice(buildTypesAt).search(/^\s*release\s*\{/m);
  if (releaseAt === -1) {
    throw new Error('with-release-signing: buildTypes.release block not found in app/build.gradle');
  }
  const releaseStart = buildTypesAt + releaseAt;
  const debugSigning = 'signingConfig signingConfigs.debug';
  const signingAt = result.indexOf(debugSigning, releaseStart);
  const nextBlockEnd = result.indexOf('\n        }', releaseStart);
  if (signingAt === -1 || (nextBlockEnd !== -1 && signingAt > nextBlockEnd)) {
    throw new Error('with-release-signing: debug signingConfig not found in buildTypes.release');
  }
  result =
    result.slice(0, signingAt) +
    'signingConfig signingConfigs.release' +
    result.slice(signingAt + debugSigning.length);

  return result;
}

const withReleaseSigning: ConfigPlugin = (config) =>
  withAppBuildGradle(config, (gradleConfig) => {
    if (gradleConfig.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: only a Groovy app/build.gradle is supported');
    }
    gradleConfig.modResults.contents = applyReleaseSigning(gradleConfig.modResults.contents);
    return gradleConfig;
  });

export default withReleaseSigning;
