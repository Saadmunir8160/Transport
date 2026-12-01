// Config plugin (Windows only) for the native (C++) part of the Android build.
//
// React Native's generated C++ folders repeat the full source path, which
// passes Windows' 260-character limit when the repo is in a deep folder
// ("ninja: error: mkdir(...): No such file or directory"). Two things fix it:
//   1. every module's .cxx build folder goes under a short path, C:/azcxx/<module>
//      (AZADMOVE_CXX_DIR to change it), and
//   2. every module uses CMake 3.31.6, whose ninja 1.12 handles long paths
//      (AZADMOVE_CMAKE_VERSION to change it). This needs Windows long paths
//      switched on (LongPathsEnabled = 1); scripts/build-apk.ps1 checks that.
// Nothing in the app itself changes.
//
// It lives in settings.gradle (gradle.beforeProject) because some modules are
// configured before the root build.gradle runs.
const { withSettingsGradle } = require('expo/config-plugins');

const MARK = '// azadmove-short-cxx';

const BLOCK = `
${MARK}
if (System.getProperty('os.name').toLowerCase().contains('windows')) {
    def azadCxxRoot = System.getenv('AZADMOVE_CXX_DIR') ?: 'C:/azcxx'
    def azadCmake = System.getenv('AZADMOVE_CMAKE_VERSION') ?: '3.31.6'
    gradle.beforeProject { p ->
        ['com.android.library', 'com.android.application'].each { id ->
            p.plugins.withId(id) {
                p.android.externalNativeBuild.cmake.buildStagingDirectory = new File(azadCxxRoot, p.name)
                p.android.externalNativeBuild.cmake.version = azadCmake
            }
        }
    }
}
`;

module.exports = function withShortNativeBuildDir(config) {
  return withSettingsGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) cfg.modResults.contents += BLOCK;
    return cfg;
  });
};
