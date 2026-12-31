import { createVuetify } from 'vuetify'

export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    ssr: true,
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
        dense: 'true',
      },
    },
  })

  nuxtApp.vueApp.use(vuetify)
})
