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
  },

  // buildDir: 'nuxt',
  srcDir: 'apps/frontend/',
  serverDir: 'apps/server',
  dir: {
    public: 'apps/public',
  },
  css: [
    'vuetify/lib/styles/main.sass',
    // TODO change google fonts to something open source inside this repo
    '@mdi/font/css/materialdesignicons.min.css',
  ],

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
  // @ts-expect-error because for some reason it's not typed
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
