// Config plugin: signs release builds with the AZAD MOVE release key.
//
// The key and its passwords never live in this repository. Gradle reads them at
// build time from a properties file (default: ~/.azadmove-signing/signing.properties,
// or the path in AZADMOVE_SIGNING_PROPERTIES) with these keys:
//   AZADMOVE_UPLOAD_STORE_FILE, AZADMOVE_UPLOAD_KEY_ALIAS,
//   AZADMOVE_UPLOAD_STORE_PASSWORD, AZADMOVE_UPLOAD_KEY_PASSWORD
// Without that file a release build stops with an error instead of quietly
// falling back to the public debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// azadmove-release-signing';

const SIGNING = `
    ${MARK}
    def azadSigningFile = file(System.getenv('AZADMOVE_SIGNING_PROPERTIES') ?: "\${System.getProperty('user.home')}/.azadmove-signing/signing.properties")
    def azadSigning = new Properties()
    if (azadSigningFile.exists()) { azadSigningFile.withInputStream { azadSigning.load(it) } }
    signingConfigs {
        release {
            if (azadSigningFile.exists()) {
                storeFile file(azadSigning['AZADMOVE_UPLOAD_STORE_FILE'])
                storePassword azadSigning['AZADMOVE_UPLOAD_STORE_PASSWORD']
                keyAlias azadSigning['AZADMOVE_UPLOAD_KEY_ALIAS']
                keyPassword azadSigning['AZADMOVE_UPLOAD_KEY_PASSWORD']
            }
        }
    }
    gradle.taskGraph.whenReady { graph ->
        if (!azadSigningFile.exists() && graph.allTasks.any { it.name.toLowerCase().contains('release') }) {
            throw new GradleException("AZAD MOVE release signing file not found: \${azadSigningFile}")
        }
    }
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARK)) return cfg;
    // add the release signing config right after the android { ... signingConfigs { debug ... } } block
    src = src.replace(/(\n\s*buildTypes\s*\{)/, `${SIGNING}$1`);
    // release build type: use the release key, not the debug key
    src = src.replace(
      /(release\s*\{[^}]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release'
    );
    if (!src.includes('signingConfig signingConfigs.release')) {
      throw new Error('withReleaseSigning: could not find the release build type in app/build.gradle');
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
