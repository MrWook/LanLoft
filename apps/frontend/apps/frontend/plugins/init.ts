import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useTypes from '~/composables/useTypes'

export default defineNuxtPlugin(async () => {
  if (!import.meta.server) {
    return
  }
  const $settings = useSettings()
  // const $user = useUser()
  // const $types = useTypes()

  await $settings.getSettings()
  // await $user.checkUser()
  // await $types.getTypes()
})
