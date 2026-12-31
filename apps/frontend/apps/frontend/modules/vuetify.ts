// eslint-disable-next-line import/no-unresolved
import { defineNuxtModule } from '@nuxt/kit'
import vuetify from 'vite-plugin-vuetify'

export default defineNuxtModule({
  setup(_options, nuxt) {
    nuxt.hooks.hook('vite:extendConfig', (config) => {
      config.plugins!.push(vuetify())
    })
  },
})
