import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

interface ClientFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseClientConfig(): ClientFirebaseConfig {
  let raw: Partial<ClientFirebaseConfig> = {};

  if (process.env.FIREBASE_CONFIG_JSON && process.env.FIREBASE_CONFIG_JSON.trim()) {
    try {
      raw = JSON.parse(process.env.FIREBASE_CONFIG_JSON) as Partial<ClientFirebaseConfig>;
    } catch {
      raw = {};
    }
  } else if (process.env.VITE_FIREBASE_API_KEY) {
    raw = {
      apiKey: process.env.VITE_FIREBASE_API_KEY,
      authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.VITE_FIREBASE_APP_ID,
      firestoreDatabaseId: process.env.VITE_FIREBASE_FIRESTORE_DB_ID,
    };
  } else {
    const localConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(localConfigPath)) {
      try {
        raw = JSON.parse(fs.readFileSync(localConfigPath, 'utf8')) as Partial<ClientFirebaseConfig>;
      } catch {
        raw = {};
      }
    }
  }

  return {
    apiKey: raw.apiKey || '',
    authDomain: raw.authDomain || '',
    projectId: raw.projectId || '',
    storageBucket: raw.storageBucket || '',
    messagingSenderId: raw.messagingSenderId || '',
    appId: raw.appId || '',
    firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
  };
}

export default defineConfig(({ command }) => {
  const clientCfg = loadFirebaseClientConfig();
  if (command === 'build' && (!clientCfg.apiKey || !clientCfg.projectId)) {
    throw new Error(
      'Configuration Firebase manquante pour le build : vérifiez la présence de firebase-applet-config.json ou des secrets FIREBASE_CONFIG_JSON / VITE_FIREBASE_*.'
    );
  }

  const rawBytes = Buffer.from(JSON.stringify(clientCfg), 'utf8');
  const keyBytes = crypto.randomBytes(16);
  const maskedBytes = Array.from(rawBytes, (b, i) => b ^ keyBytes[i % keyBytes.length]);

  return {
    base: './',
    define: {
      __OEM_CFG_KEY__: JSON.stringify(Array.from(keyBytes)),
      __OEM_CFG_DATA__: JSON.stringify(maskedBytes),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'icon.svg',
          'icon.png',
        ],
        manifest: {
          id: './',
          name: 'OEM — Objectif Examens Mali',
          short_name: 'OEM Mali',
          description: 'Plateforme numérique d’évaluation et de gestion des examens scolaires au Mali.',
          theme_color: '#3b0764',
          background_color: '#f8f7fb',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: './',
          scope: './',
          lang: 'fr',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
      }),
      {
        name: 'oem-production-hardening',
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

          const indexHtmlPath = path.resolve(distDir, 'index.html');
          if (!fs.existsSync(indexHtmlPath)) {
            return;
          }

          let html = fs.readFileSync(indexHtmlPath, 'utf8');

          // Inline minified CSS inside index.html so Ctrl+U renders dense compiled output
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.\/assets\/[^"']+\.css)["'][^>]*>/gi,
            (match, relHref: string) => {
              const cssPath = path.resolve(distDir, relHref.replace(/^\.\//, ''));
              if (!fs.existsSync(cssPath)) {
                return match;
              }
              const cssText = fs.readFileSync(cssPath, 'utf8').replace(/\r?\n|\r/g, '').trim();
              fs.rmSync(cssPath, { force: true });
              return `<style>${cssText}</style>`;
            }
          );

          // Strip HTML comments and inter-tag whitespace for a compact single-line index.html
          html = html
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/\r?\n|\r/g, '')
            .replace(/>\s+</g, '><')
            .trim();

          fs.writeFileSync(indexHtmlPath, html, 'utf8');
        },
      },
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild' as const,
      target: 'es2020',
      rollupOptions: {
        output: {
          chunkFileNames: 'assets/_0x[hash].js',
          entryFileNames: 'assets/_0x[hash].js',
          assetFileNames: 'assets/_0x[hash].[ext]',
        },
      },
    },
    esbuild: {
      legalComments: 'none' as const,
      drop: ['debugger' as const],
      pure: ['console.debug', 'console.info'],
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
