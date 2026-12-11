import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

type AppMode = 'student' | 'admin' | 'full';

function resolveAppMode(): AppMode {
  const raw = String(process.env.VITE_APP_MODE || process.env.APP_MODE || 'full')
    .trim()
    .toLowerCase();
  if (raw === 'student' || raw === 'estudiante') return 'student';
  if (raw === 'admin' || raw === 'docente' || raw === 'teacher') return 'admin';
  return 'full';
}

function readAppVersion(): string {
  try {
    const courseFile = fs.readFileSync(
      path.resolve(__dirname, 'src/data/cybersecurityCourse.ts'),
      'utf-8'
    );
    return courseFile.match(/export const APP_VERSION = '([^']+)'/)?.[1] || 'v2.6';
  } catch {
    return 'v2.6';
  }
}

export default defineConfig(({ command }) => {
  const appMode = resolveAppMode();
  const appVersion = readAppVersion();
  const buildTimestamp = Date.now();
  const buildId = `${appVersion}-${appMode}-${buildTimestamp}`;
  const isAdminBuild = appMode === 'admin';

  const manifestConfig = {
    id: isAdminBuild ? './?pwa=admin-v2' : './?pwa=aula-v2',
    name: isAdminBuild
      ? 'Consola Administrativa · Aula Virtual IPU'
      : 'Aula Virtual · IPU Antonio López Fernández',
    short_name: isAdminBuild ? 'Admin IPU' : 'Aula IPU',
    description: isAdminBuild
      ? 'Consola privada de administración docente del Aula Virtual IPU Antonio López Fernández.'
      : 'Simulador educativo tipo Moodle del IPU Antonio López Fernández. Curso de Ciberseguridad del Prof. Eduardo Sanamé Durán.',
    theme_color: '#FFFFFF',
    background_color: '#F8F9FA',
    display: 'standalone' as const,
    display_override: ['standalone', 'minimal-ui'] as ('standalone' | 'minimal-ui')[],
    prefer_related_applications: false,
    orientation: 'portrait-primary' as const,
    start_url: './',
    scope: './',
    lang: 'es',
    icons: [
      {
        src: './pwa-v2-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: './pwa-v2-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: './pwa-v2-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  return {
    // Relative base so the app works seamlessly both at root and on GitHub Pages subpaths
    base: './',
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_MODE__: JSON.stringify(appMode),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'aula-version-json-plugin',
        transformIndexHtml(html) {
          let nextHtml = html;
          if (command === 'serve' && !nextHtml.includes('manifest.webmanifest')) {
            nextHtml = nextHtml.replace(
              '</head>',
              '    <link rel="manifest" href="./manifest.webmanifest" />\n  </head>'
            );
          }
          if (!isAdminBuild) return nextHtml;
          return nextHtml
            .replace(
              /<title>.*?<\/title>/,
              '<title>Consola Administrativa · Aula Virtual IPU</title>'
            )
            .replace(
              'content="Aula Virtual · IPU Antonio López Fernández"',
              'content="Consola Administrativa · Aula Virtual IPU"'
            )
            .replace(
              'content="Aula IPU"',
              'content="Admin IPU"'
            )
            .replace(
              /content="Simulador educativo tipo Moodle[^"]*"/g,
              'content="Consola privada de administración docente del Aula Virtual IPU Antonio López Fernández."'
            );
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath === '/manifest.webmanifest' || urlPath.endsWith('/manifest.webmanifest')) {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader(
                'Cache-Control',
                'no-store, no-cache, must-revalidate, proxy-revalidate'
              );
              res.end(JSON.stringify(manifestConfig));
              return;
            }
            if (urlPath === '/version.json' || urlPath.endsWith('/version.json')) {
              const liveVersion = readAppVersion();
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader(
                'Cache-Control',
                'no-store, no-cache, must-revalidate, proxy-revalidate'
              );
              res.end(
                JSON.stringify({
                  version: liveVersion,
                  mode: appMode,
                  buildId,
                  timestamp: buildTimestamp,
                })
              );
              return;
            }
            next();
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            const internalAssetsDir = path.join(distDir, 'assets', 'aistudio');
            if (fs.existsSync(internalAssetsDir)) {
              fs.rmSync(internalAssetsDir, { recursive: true, force: true });
            }
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(
                {
                  version: readAppVersion(),
                  mode: appMode,
                  buildId,
                  timestamp: buildTimestamp,
                },
                null,
                2
              ),
              'utf-8'
            );
          }
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [],
        includeManifestIcons: false,
        manifest: manifestConfig,
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
          globIgnores: [
            '**/assets/aistudio/**',
            '**/version.json',
            '**/src/assets/**',
            '**/pwa-192x192.png',
            '**/pwa-512x512.png',
            '**/pwa-maskable-512x512.png',
            '**/apple-touch-icon.png',
            '**/icon.svg',
          ],
          navigateFallbackDenylist: [/version\.json/, /^\/api\//, /\/assets\//, /\/docs\//],
          runtimeCaching: [
            {
              urlPattern: /^\/api\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/version\.json(\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /\/assets\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'aula-assets-cache',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/docs\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'aula-docs-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/(?:pwa-v2|apple-touch-icon-v2|icon-v2)[^/]*\.(?:png|svg)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'aula-icons-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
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
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
