import path from 'node:path';
import { defineConfig } from '@rsbuild/core';
import { pluginLess } from '@rsbuild/plugin-less';
import { pluginNodePolyfill } from '@rsbuild/plugin-node-polyfill';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginSvgr } from '@rsbuild/plugin-svgr';

const commonIgnoreWarnings = [];

// Local version for standalone build
const version = '1.0.0';

// Load environment variables
const PICS_UPLOAD_CATALOG = process.env.PICS_UPLOAD_CATALOG || 'upload';
const PICS_UPLOADER_NAME = process.env.PICS_UPLOADER_NAME || 'auto-upload';

export default defineConfig({
  tools: {
    rspack: {
      watchOptions: {
        ignored: [
          '**/.git/**',
          '**/web-ext-profile/**',
          '**/extension_output/**',
          'dist/**', // Only ignore THIS app's dist folder, not workspace packages
          '**/node_modules/**',
        ],
      },
      ignoreWarnings: commonIgnoreWarnings,
    },
  },
  environments: {
    web: {
      source: {
        entry: {
          index: './src/index.tsx',
          popup: './src/extension/popup/index.tsx',
        },
        htmlTemplate: './src/index.html',
      },
      output: {
        target: 'web',
        sourceMap: true,
      },
    },
    iife: {
      source: {
        entry: {
          worker: './src/scripts/worker.ts',
          'stop-water-flow': './src/scripts/stop-water-flow.ts',
          'water-flow': './src/scripts/water-flow.ts',
          'content/autoUpload': './src/scripts/content/autoUpload.ts',
        },
      },
      output: {
        target: 'web-worker',
        sourceMap: true,
        filename: {
          js: '../../scripts/[name].js',
        },
      },
    },
  },
  dev: {
    writeToDisk: true,
    lazyCompilation: false, // Disable lazy compilation for Chrome extension compatibility
  },
  output: {
    polyfill: 'entry',
    injectStyles: true,
    copy: [
      { from: './static', to: './' },
      // Note: These paths are for the original monorepo structure
      // For standalone build, we'll skip copying workspace files
      // {
      //   from: path.resolve(__dirname, './packages/@midscene/shared/dist-inspect'),
      //   to: 'scripts',
      // },
      // {
      //   from: path.resolve(__dirname, './packages/@midscene/recorder/dist/recorder-iife.js'),
      //   to: 'scripts',
      // },
    ],
    sourceMap: true,
    externals: ['sharp'],
  },
  source: {
    define: {
      __SDK_VERSION__: JSON.stringify(version),
      __PICS_UPLOAD_CATALOG__: JSON.stringify(PICS_UPLOAD_CATALOG),
      __PICS_UPLOADER_NAME__: JSON.stringify(PICS_UPLOADER_NAME),
    },
  },
  resolve: {
    alias: {
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
    },
  },
  plugins: [
    pluginReact(),
    pluginNodePolyfill(),
    pluginLess(),
    pluginSvgr(),
    // pluginTypeCheck(), // Disable type checking for now
  ],
});
