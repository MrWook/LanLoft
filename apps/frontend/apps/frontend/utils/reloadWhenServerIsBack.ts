export const SERVER_BACK_POLL_MS = 2000

// Any answer below 500 proves the server runs again, a 401 or 403 of a logged-out screen included. A network error
// means nothing listens, and the proxy answers 502, 503 or 504 while the backend is down.
const isServerBack = (error: unknown) => {
  const { statusCode } = error as { statusCode?: number }
  return typeof statusCode === 'number' && statusCode < 500
}

// The tab that started the restore hears of it twice, from its own request and from the live update, and polls once.
let waiting: Promise<void> | null = null

// After a restore the backend answers for a moment before it exits, so the first check waits one interval. The
// settings are public, so a guest's tab can ask for them too. Plain $fetch, since useApiCall would toast every
// attempt while the server is down.
const waitAndReload = async () => {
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
    } catch (error) {
      isBack = isServerBack(error)
    }
  }
  window.location.reload()
}

export default function reloadWhenServerIsBack() {
  waiting ??= waitAndReload()
  return waiting
}
