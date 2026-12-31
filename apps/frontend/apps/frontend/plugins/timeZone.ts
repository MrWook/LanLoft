import useTimeZone from '~/composables/useTimeZone'

// the datetime formats of a locale by name
type DateTimeFormats = Record<string, Intl.DateTimeFormatOptions>

// The formats of $d carry the time zone of the LAN party, so every date it formats is in that zone, on the server as
// in the browser (see useTimeZone). Runs after init.ts, which loads the settings while the server renders.
export default defineNuxtPlugin((nuxtApp) => {
  const { $i18n } = nuxtApp
  const { timeZone } = useTimeZone()

  watch(
    timeZone,
    (zone) => {
      for (const locale of $i18n.availableLocales) {
        const formats = $i18n.getDateTimeFormat<DateTimeFormats>(locale)
        $i18n.setDateTimeFormat<DateTimeFormats>(
          locale,
          Object.fromEntries(
            Object.entries(formats).map(([name, format]) => [
              name,
              { ...format, timeZone: zone },
            ]),
          ),
        )
      }
    },
    { immediate: true },
  )
})
