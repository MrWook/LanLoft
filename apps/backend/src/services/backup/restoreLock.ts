// One restore at a time: a second one would extract and import over the first. A restore that succeeded keeps the lock,
// as the server restarts right after it and a request in that gap must not restore on top of it.
let isRestoring = false

export const acquireRestoreLock = () => {
  if (isRestoring) {
    return false
  }
  isRestoring = true
  return true
}

export const releaseRestoreLock = () => {
  isRestoring = false
}
