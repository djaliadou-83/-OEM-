import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
          const unusedAttachDir = path.resolve(distDir, 'assets', 'aistudio');
          if (fs.existsSync(unusedAttachDir)) {
            fs.rmSync(unusedAttachDir, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild' as const,
      target: 'es2020',
      rollupOptions: {
        output: {
          chunkFileNames: 'assets/oem-[hash].js',
          entryFileNames: 'assets/oem-[hash].js',
          assetFileNames: 'assets/oem-[hash].[ext]',
        },
      },
    },
    esbuild: {
      legalComments: 'none' as const,
      drop: ['debugger' as const],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
