export const SERVER_BACK_POLL_MS = 2000

// After a restore the backend answers for a moment before it exits, so the first check waits one interval. The
// settings are public, so a guest's tab can ask for them too. Plain $fetch, since useApiCall would toast every
// attempt while the server is down.
export default async function reloadWhenServerIsBack() {
  const { apiUrl } = useRuntimeConfig().public
  let isBack = false
  while (!isBack) {
    // eslint-disable-next-line compat/compat
    await new Promise((resolve) => {
      setTimeout(resolve, SERVER_BACK_POLL_MS)
    })
    try {
      await $fetch(`${apiUrl}/api/admin/settings`, { credentials: 'include' })
      isBack = true
    } catch {
      // the server is still down, the next round asks again
    }
  }
  window.location.reload()
}
