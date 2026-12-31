// A page that opens from the worker's cache can come from an earlier build, whose chunks the deploy replaced. Offline
// the chunk can't be fetched, which would leave a blank page, so the static offline page takes over. Online, Nuxt's own
// handling reloads the page.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:chunkError', () => {
    if (navigator.onLine) {
      return
    }
    window.location.replace('/offline.html')
  })
})
