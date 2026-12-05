import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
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

function computeSriSha384(filePath: string): string {
  const digest = crypto.createHash('sha384').update(fs.readFileSync(filePath)).digest('base64');
  return `sha384-${digest}`;
}

export default defineConfig(({ command }) => {
  const clientCfg = loadFirebaseClientConfig();
  if (command === 'build' && !clientCfg.apiKey) {
    console.warn(
      'Configuration Firebase manquante : définissez FIREBASE_CONFIG_JSON ou VITE_FIREBASE_* dans les secrets GitHub.'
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

          // Inline minified CSS inside index.html so Ctrl+U renders dense compiled output and saves 1 RTT
          html = html.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.\/assets\/[^"']+\.css)["'][^>]*>/gi,
            (match, relHref: string) => {
              const cssPath = path.resolve(distDir, relHref.replace(/^\.\//, ''));
              if (!fs.existsSync(cssPath)) {
                return match;
              }
              const cssText = fs.readFileSync(cssPath, 'utf8').trim();
              fs.rmSync(cssPath, { force: true });
              return `<style>${cssText}</style>`;
            }
          );

          // Add genuine SHA-384 Subresource Integrity hashes to built module scripts & preloads
          html = html.replace(
            /<script\b([^>]*\bsrc=["'](\.\/assets\/[^"']+\.js)["'][^>]*)><\/script>/gi,
            (match, attrs: string, relSrc: string) => {
              const jsPath = path.resolve(distDir, relSrc.replace(/^\.\//, ''));
              if (!fs.existsSync(jsPath)) {
                return match;
              }
              const sri = computeSriSha384(jsPath);
              const cleanAttrs = attrs
                .replace(/\bintegrity=["'][^"']*["']/gi, '')
                .replace(/\bcrossorigin(?:=["'][^"']*["'])?/gi, '')
                .trim();
              return `<script ${cleanAttrs} crossorigin="anonymous" integrity="${sri}"></script>`;
            }
          );

          html = html.replace(
            /<link\b([^>]*\brel=["']modulepreload["'][^>]*\bhref=["'](\.\/assets\/[^"']+\.js)["'][^>]*)>/gi,
            (match, attrs: string, relHref: string) => {
              const jsPath = path.resolve(distDir, relHref.replace(/^\.\//, ''));
              if (!fs.existsSync(jsPath)) {
                return match;
              }
              const sri = computeSriSha384(jsPath);
              const cleanAttrs = attrs
                .replace(/\bintegrity=["'][^"']*["']/gi, '')
                .replace(/\bcrossorigin(?:=["'][^"']*["'])?/gi, '')
                .trim();
              return `<link ${cleanAttrs} crossorigin="anonymous" integrity="${sri}">`;
            }
          );

          // Collapse all formatting/comments into a single dense production line
          html = html
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/\r?\n|\r/g, '')
            .replace(/>\s+</g, '><')
            .replace(/\s{2,}/g, ' ')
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
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('firebase')) return 'fb';
            if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('dompurify')) {
              return 'doc';
            }
            if (id.includes('write-excel-file')) return 'xls';
            if (id.includes('lucide-react')) return 'ico';
            if (id.includes('react')) return 'core';
            return 'lib';
          },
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
