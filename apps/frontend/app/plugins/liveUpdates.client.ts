import createLiveUpdates from '~/utils/createLiveUpdates'

// One connection for the whole app, the pages subscribe to it through useLiveUpdates
export default defineNuxtPlugin(() => {
  const $config = useRuntimeConfig()

  return {
    provide: {
      liveUpdates: createLiveUpdates($config.public.apiUrl),
    },
  }
})
