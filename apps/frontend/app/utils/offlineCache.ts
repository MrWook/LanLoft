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

// The id of the user who logged in on this browser last, or null when none did or the storage is blocked.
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

// A session that ended without a logout (expired, ended elsewhere) leaves the pages of its user. The stored id tells that
// someone logged in on this browser, so a guest who never did keeps the pages the worker cached.
export const forgetOfflineUserIfKnown = async (): Promise<void> => {
  if (readLastUser() !== null) {
    await forgetOfflineUser()
  }
}

// A login of the same user keeps the pages (a reload, a login after the session expired), another user must not open the
// first one's pages offline. The id survives a reload in localStorage. A browser that blocks the storage knows no earlier
// user, so every login clears the pages there.
export const switchOfflineUser = async (userId: number): Promise<void> => {
  const isSameUser = readLastUser() === String(userId)
  writeLastUser(userId)
  if (!isSameUser) {
    await clearOfflinePages()
  }
}
