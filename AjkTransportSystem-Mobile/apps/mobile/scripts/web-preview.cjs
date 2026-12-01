// Local browser preview of the Android app (`npm run web`). The shipped app
// stays Android-only: app.config.ts adds "web" only when this flag is set.
const { spawn } = require('node:child_process');

const child = spawn('npx', ['expo', 'start', '--web', '--port', process.env.PORT || '8088', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  // EXPO_NO_WEB_SETUP: the web packages are installed; skip Expo's check of app.json's platforms
  env: { ...process.env, AZAD_WEB_PREVIEW: '1', EXPO_NO_WEB_SETUP: '1' },
});
child.on('exit', (code) => process.exit(code ?? 0));
