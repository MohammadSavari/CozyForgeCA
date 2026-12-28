import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// The layers of the site. Each may only use the ones named here, and itself. Pages (src/app) may use all.
const LAYERS = {
  'src/core': [],
  'src/ui': ['src/core'],
  'src/features/settings': ['src/core', 'src/ui'],
  'src/features/studios': ['src/core', 'src/ui', 'src/features/settings'],
  'src/features/products': ['src/core', 'src/features/settings'],
  'src/features/orders': ['src/core', 'src/features/settings'],
  'src/features/listings': ['src/core'],
  'src/features/access': ['src/core', 'src/features/settings', 'src/features/orders'],
  'src/features/etsy': ['src/core', 'src/features/orders', 'src/features/products'],
};
const zones = [
  ...Object.entries(LAYERS).map(([layer, uses]) => ({
    target: `./${layer}`, from: './src', except: [layer, ...uses].map(l => l.replace('src/', './')),
    message: 'This layer may not use that one: see LAYERS in eslint.config.mjs.',
  })),
  { target: ['./src/ui', './src/features', './src/app'], from: './db', message: 'Use src/core for the database, files and settings of the server.' },
  { target: ['./src/core', './src/ui', './src/app'], from: './studios', message: 'Use src/features/studios.' },
];

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ['src/**'], rules: { 'import/no-restricted-paths': ['error', { zones }] } },
  globalIgnores(['.next/**', 'next-env.d.ts', 'studios/**', 'data/**']),
]);
