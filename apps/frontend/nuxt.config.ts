import vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'
import manifest from './config/manifest'
import head from './config/head'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: true,
  compatibilityDate: '2025-04-07',
  telemetry: false,
  devtools: { enabled: false },
  build: {
    transpile: [
      'vuetify', // We need to import some components directly for dynamic components, those have to be transpiled when importing them like that
    ],
  },
  vite: {
    plugins: [vuetify({ autoImport: true })],
    vue: {
      template: {
        transformAssetUrls,
      },
    },
    optimizeDeps: {
      include: [
        'workbox-window',
        'date-fns',
        '@fastify/type-provider-typebox',
        'showdown', // CJS
        'xss', // CJS
      ],
    },
  },

  // buildDir: 'nuxt',
  srcDir: 'apps/frontend/',
  serverDir: 'apps/server',
  dir: {
    public: 'apps/public',
  },

  modules: [
    '@vueuse/nuxt',
    [
      '@nuxtjs/i18n',
      {
        restructureDir: 'apps/i18n',
        // this is needed for the server side for some reason
        locales: [
          { code: 'de', iso: 'de-DE', file: './de.json' },
          { code: 'en', iso: 'en-US', file: './en.json' },
        ],
        defaultLocale: 'de',
      },
    ],
    '@vite-pwa/nuxt',
  ],

  runtimeConfig: {
    apiUrl: '',
    baseUrl: '',
    liveStreamUrl: '',
    publicUrl: '',
    staticUrl: '',
    imageUrl: '',
    imageNotFound: '',
    filesUrl: '',
    public: {
      apiUrl: '',
      baseUrl: '',
      liveStreamUrl: '',
      publicUrl: '',
      staticUrl: '',
      imageUrl: '',
      imageNotFound: '',
      filesUrl: '',
    },
  },
  app: {
    head,
  },
  nitro: {
    // Serves the js/css/fonts as brotli/gzip files compressed at build time,
    // the node server does not compress responses on its own
    compressPublicAssets: true,
  },
  // `nuxt build --envName visual` builds for the visual regression tests (apps/e2e/playwright.visual.config.ts),
  // into folders of its own so that it does not clash with a running `nuxt dev` or a production build
  $env: {
    visual: {
      buildDir: '.nuxt/visual',
      nitro: {
        output: { dir: '.output/visual' },
      },
    },
  },
  pwa: {
    devOptions: {
      enabled: true, // test PWA in dev
    },
    registerType: 'autoUpdate',
    manifest,
    workbox: {
      navigateFallback: '/',
    },
  },
})
