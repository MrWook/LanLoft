import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import icons from '~~/config/vuetifyIcons'

export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    ssr: true,
    icons,
    theme: {
      defaultTheme: 'dark',
      themes: {
        dark: {
          colors: {
            background: '#161618',
          },
        },
      },
    },
    defaults: {
      VSelect: {
        variant: 'underlined',
      },
      VTextField: {
        variant: 'underlined',
      },
      VCombobox: {
        variant: 'underlined',
      },
      VAutocomplete: {
        variant: 'underlined',
      },
      VRow: {
        density: 'comfortable',
      },
    },
  })

  nuxtApp.vueApp.use(vuetify)
})
