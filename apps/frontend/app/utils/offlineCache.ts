// The cache of the pages that open offline (nuxt.config.ts), whose HTML is rendered for the user who visited.
export const OFFLINE_CACHE_NAME = 'pages-offline'
export const LAST_USER_KEY = 'lanloft-last-user'

// A browser without the Cache API (or a context that blocks it) has no cache to clear, and a failed delete must not
// break the logout or the login that asked for it.
export const clearOfflinePages = async (): Promise<void> => {
  if (typeof caches === 'undefined') {
    return
  }
  try {
    await caches.delete(OFFLINE_CACHE_NAME)
  } catch {
    // nothing to do, the cache keeps the pages until the next logout
  }
}

const readLastUser = (): string | null => {
  try {
    return localStorage.getItem(LAST_USER_KEY)
  } catch {
    // storage is blocked, so no earlier user is known and the cache goes
    return null
  }
}

const writeLastUser = (userId: number | null) => {
  try {
    if (userId === null) {
      localStorage.removeItem(LAST_USER_KEY)
    } else {
      localStorage.setItem(LAST_USER_KEY, String(userId))
    }
  } catch {
    // storage is blocked, the next login clears the cache then
  }
}

// The logout clears the pages of the user who leaves.
export const forgetOfflineUser = async (): Promise<void> => {
  writeLastUser(null)
  await clearOfflinePages()
}

// A login of the same user keeps the pages (a session that expired, a reload), another user must not open the first
// one's pages offline. The id survives a reload in localStorage.
export const switchOfflineUser = async (userId: number): Promise<void> => {
  const isSameUser = readLastUser() === String(userId)
  writeLastUser(userId)
  if (!isSameUser) {
    await clearOfflinePages()
  }
}
