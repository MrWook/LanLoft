import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import { de, en } from 'vuetify/locale'
import icons from '~~/config/vuetifyIcons'

export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    ssr: true,
    icons,
    // the texts of Vuetify's own components, e.g. the pagination of VDataTable
    locale: {
      locale: nuxtApp.$i18n.locale.value,
      fallback: 'en',
      messages: { de, en },
    },
    theme: {
      defaultTheme: 'dark',
      themes: {
        dark: {
          colors: {
            background: '#161618',
            // the announcement strip, amber to stand out from the app bar and the toasts
            announcement: '#FFB300',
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

  watch(nuxtApp.$i18n.locale, (locale) => {
    vuetify.locale.current.value = locale
  })

  nuxtApp.vueApp.use(vuetify)
})
