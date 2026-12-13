import { applyReleaseSigning, RELEASE_SIGNING_ENV } from './with-release-signing';

// Trecho do app/build.gradle gerado pelo template do Expo SDK 58 (expo-template-bare-minimum).
const templateGradle = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            // see https://reactnative.dev/docs/signed-apk-android.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('applyReleaseSigning', () => {
  it('adds a release signingConfig that reads every value from the environment', () => {
    const result = applyReleaseSigning(templateGradle);

    const signingConfigs = result.slice(
      result.indexOf('signingConfigs {'),
      result.indexOf('buildTypes {'),
    );
    expect(signingConfigs).toContain('        release {');
    for (const name of Object.values(RELEASE_SIGNING_ENV)) {
      expect(signingConfigs).toContain(`'${name}'`);
    }
    expect(signingConfigs).toContain("storeFile file('debug.keystore')");
  });

  it('signs the release build type with the release config and keeps debug on the debug key', () => {
    const result = applyReleaseSigning(templateGradle);

    const buildTypes = result.slice(result.indexOf('buildTypes {'));
    const debugType = buildTypes.slice(0, buildTypes.indexOf('release {'));
    const releaseType = buildTypes.slice(buildTypes.indexOf('release {'));
    expect(debugType).toContain('signingConfig signingConfigs.debug');
    expect(releaseType).toContain('signingConfig signingConfigs.release');
    expect(releaseType).not.toContain('signingConfig signingConfigs.debug');
  });

  it('writes no secret value into the gradle file', () => {
    const result = applyReleaseSigning(templateGradle);
    const signingConfigsStart = result.indexOf('signingConfigs {');
    const added = result.slice(
      signingConfigsStart,
      result.indexOf('        debug {', signingConfigsStart),
    );

    expect(added).not.toMatch(/storePassword\s+'/);
    expect(added).not.toMatch(/keyPassword\s+'/);
    expect(added).toContain('System.getenv');
  });

  it('fails release tasks when a variable is missing', () => {
    const result = applyReleaseSigning(templateGradle);

    expect(result).toContain("taskNames.any { it.toLowerCase().contains('release') }");
    expect(result).toContain('throw new GradleException');
  });

  it('is idempotent', () => {
    const once = applyReleaseSigning(templateGradle);
    expect(applyReleaseSigning(once)).toBe(once);
  });

  it('throws when the template no longer has the expected blocks', () => {
    expect(() => applyReleaseSigning('android {}\n')).toThrow('signingConfigs block not found');
    expect(() =>
      applyReleaseSigning('android {\n    signingConfigs {\n    }\n    buildTypes {\n    }\n}\n'),
    ).toThrow('buildTypes.release block not found');
  });
});
