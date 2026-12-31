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
          // The hall's scoreboard: a black housing, flat panels and lit colours that each have one job, amber the
          // time and the announcements, red what is live or wrong, green what is ready or won
          colors: {
            'background': '#0B0D12',
            'surface': '#151922',
            'surface-bright': '#1D2230',
            'surface-variant': '#C9D1E0',
            'on-background': '#E9EDF5',
            'on-surface': '#E9EDF5',
            'primary': '#FFB21E',
            'secondary': '#C9D1E0',
            'error': '#FF4D3D',
            'success': '#3DDC84',
            'warning': '#FFD84D',
            'info': '#5CC8FF',
            // the 1px joints between the panels, instead of shadows
            'seam': '#262C38',
            // secondary text, 6.1:1 on the panels
            'dim': '#8A93A6',
            // the announcement strip, amber to stand out from the app bar and the toasts
            'announcement': '#FFB21E',
            // the timetable events: unlit until they run, lit red while live, dark once past
            'event-upcoming': '#2B3345',
            'event-running': '#FF4D3D',
            'event-past': '#232835',
            // Vuetify would put white on the lit red (3.3:1), the black of the housing reads at 5.9:1
            'on-event-running': '#0B0D12',
            'on-error': '#0B0D12',
          },
          variables: {
            'border-color': '#E9EDF5',
            'border-opacity': 0.14,
          },
        },
        // Only the overlays of the stream use it (?theme=light), for a scene with a bright background. It has every
        // color the dark theme defines, so the components of the app render in it as well.
        light: {
          colors: {
            'background': '#F4F6FA',
            'surface': '#FFFFFF',
            'surface-bright': '#FFFFFF',
            'surface-variant': '#4A5368',
            'on-background': '#151922',
            'on-surface': '#151922',
            'primary': '#B36B00',
            'secondary': '#4A5368',
            'error': '#C62828',
            'success': '#1B7F46',
            'warning': '#8A6A00',
            'info': '#0B6EA0',
            'seam': '#D5DAE3',
            'dim': '#5B6578',
            'announcement': '#FFB21E',
            'event-upcoming': '#DDE2EC',
            'event-running': '#C62828',
            'event-past': '#E9ECF2',
            'on-event-running': '#FFFFFF',
            'on-error': '#FFFFFF',
          },
        },
      },
    },
    defaults: {
      // flat boards, the seams in assets/styles/arena.scss draw their edges
      VCard: {
        elevation: 0,
      },
      VAppBar: {
        flat: true,
        color: 'background',
      },
      VNavigationDrawer: {
        color: 'background',
      },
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
