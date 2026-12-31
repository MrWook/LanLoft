import createLiveUpdates from '~/utils/createLiveUpdates'

// One connection for the whole app, the pages subscribe to it through useLiveUpdates
export default defineNuxtPlugin(() => {
  const $config = useRuntimeConfig()
  const liveUpdates = createLiveUpdates($config.public.apiUrl)
  // The first open refreshes every topic that has a listener then. The socket on its own opens before the page that
  // was rendered on the server has hydrated and subscribed, so the page would miss that refresh, the one that corrects
  // a page the service worker answered from its cache.
  onNuxtReady(() => {
    liveUpdates.connect()
  })

  return {
    provide: { liveUpdates },
  }
})
