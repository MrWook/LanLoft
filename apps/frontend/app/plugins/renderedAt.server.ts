// The time of the render goes into the page, so a copy of it in the worker's cache can tell since when it is shown
// (see useOnlineState).
export default defineNuxtPlugin(() => {
  useHead({
    meta: [{ name: 'lanloft-rendered-at', content: new Date().toISOString() }],
  })
})
