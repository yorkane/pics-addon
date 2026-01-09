/**
 * web-ext configuration
 * https://extensionworkshop.com/documentation/develop/web-ext-command-reference/
 */

module.exports = {
  // Ignore certain files when packaging
  ignoreFiles: [
    'node_modules',
    'src',
    '*.config.*',
    'tsconfig.json',
    'package.json',
    'pnpm-lock.yaml',
    'web-ext-config.cjs',
    'scripts',
    'extension_output',
  ],

  // Build configuration
  build: {
    overwriteDest: true,
  },

  // Run configuration
  run: {
    target: ['chromium'],
    startUrl: ['https://google.com'],
    // chromiumBinary: 让 web-ext 自动查找 Chrome 浏览器
    // Windows: web-ext 会自动查找 Chrome/Edge
    // macOS: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
    // Linux: google-chrome 或 chromium-browser
    chromiumProfile: './web-ext-profile',
    keepProfileChanges: true,
    profileCreateIfMissing: true,
    // Note: Chrome does not support auto-pinning extensions via command line
    // Users need to manually pin the extension on first run by clicking the puzzle icon
    args: [],
  },
};
