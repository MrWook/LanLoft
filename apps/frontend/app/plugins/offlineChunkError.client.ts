import useOnlineState from '~/composables/useOnlineState'

// A page that opens from the worker's cache can come from an earlier build, whose chunks the deploy replaced. Offline
// the chunk can't be fetched, which would leave a blank page, so the static offline page takes over. Online, Nuxt's own
// handling reloads the page. Offline is what the browser says or what the page found out (useOnlineState), as a
// server that can't be reached keeps the browser online.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:chunkError', async () => {
    const { isOffline } = await nuxtApp.runWithContext(() => useOnlineState())
    if (navigator.onLine && !isOffline.value) {
      return
    }
    window.location.replace('/offline.html')
  })
})
