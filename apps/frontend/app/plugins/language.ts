import useSettings from '~/composables/useSettings'

// The party has one language, the `language` setting, which the content (rules, FAQ, game texts) is written in, so
// the app's own texts follow it rather than the browser or the address. Runs after init.ts, which loads the settings
// while the server renders; the browser starts from the same state in the payload, so the hydration agrees.
export default defineNuxtPlugin(async (nuxtApp) => {
  const { settings } = useSettings()
  const language = () => settings.value.config.language

  await nuxtApp.$i18n.setLocale(language())
  // an admin who changes the setting changes it for every open tab, through the settings reload of the live updates
  watch(language, (next) => {
    void nuxtApp.$i18n.setLocale(next)
  })
})
