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
      'xss', // CJS: the server build can't read the named export getDefaultWhiteList of markdownFactory.ts from the external module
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
        'xss', // CJS
      ],
    },
  },

  modules: ['@vueuse/nuxt', '@nuxtjs/i18n', '@vite-pwa/nuxt'],

  i18n: {
    // this is needed for the server side for some reason
    locales: [
      { code: 'de', iso: 'de-DE', file: './de.json' },
      { code: 'en', iso: 'en-US', file: './en.json' },
    ],
    defaultLocale: 'de',
    // The party has one language, the `language` setting (plugins/language.ts), so no page has a prefix of its own
    // and the browser's language decides nothing
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
  },

  // set from the LAN_LOFT_* variables by server/plugins/config.ts
  runtimeConfig: {
    apiUrl: '',
    publicUrl: '',
    imageUrl: '',
    imageNotFound: '',
    public: {
      apiUrl: '',
      publicUrl: '',
      imageUrl: '',
      imageNotFound: '',
    },
  },
  app: {
    head,
  },
  // bundled with the app instead of loaded from a font host, since the party runs without internet
  css: [
    '@fontsource/barlow/400.css',
    '@fontsource/barlow/500.css',
    '@fontsource/barlow/600.css',
    '@fontsource/barlow/700.css',
    '@fontsource/barlow-condensed/600.css',
    '@fontsource/barlow-condensed/700.css',
    '@fontsource-variable/doto/full.css',
    '~/assets/styles/arena.scss',
  ],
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
    // A release reloads open tabs, which can lose the text of an open editor. That is accepted: the image is rarely
    // updated while someone edits content, and a prompt would leave every other tab on the old version.
    registerType: 'autoUpdate',
    manifest,
    // browsers fetch the manifest without credentials, so a proxy with basic auth in front of the app answers 401
    useCredentials: true,
    workbox: {
      // shows the notifications of the web push, see public/push-sw.js
      importScripts: ['/push-sw.js'],
      // The server renders every page for its user, so there is no app shell to answer navigations with. A fallback
      // would also have to be precached: with '/' Workbox threw `non-precached-url` and the worker never installed,
      // which left the push without a service worker.
      navigateFallback: null,
    },
  },
})
