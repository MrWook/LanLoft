import vuetify, { transformAssetUrls } from 'vite-plugin-vuetify'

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
})
