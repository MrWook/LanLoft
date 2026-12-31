import { ENVS } from './config/env/common'
import config from './config/env/application'

const env = (process.env.APP_ENV ?? 'local') as ENVS
const envConfig = config[env]
// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-04-07',
  telemetry: false,
  devtools: { enabled: false },
  build: {
    transpile: [
      'vuetify', // We need to import some components directly for dynamic components, those have to be transpiled when importing them like that
    ],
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
    '~/modules/vuetify.ts',
  ],

  runtimeConfig: {
    public: {
      ...envConfig,
      publicUrl: `${envConfig.apiUrl}/public`,
      staticUrl: `${envConfig.apiUrl}/public/files`,
      imageUrl: `${envConfig.apiUrl}/public/images`,
      imageNotFound: `${envConfig.apiUrl}/public/images/image-not-found.png`,
      filesUrl: `${envConfig.apiUrl}/api/files`,
      i18n: {
        baseUrl: envConfig.baseUrl,
      },
    },
  },
})
