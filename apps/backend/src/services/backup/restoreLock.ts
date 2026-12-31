// One restore at a time: a second one would extract and import over the first. A restore that succeeded keeps the lock,
// as the server restarts right after it and a request in that gap must not restore on top of it. So does one that
// stopped after it dropped the tables, which restarts the server as well.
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

// Read by the guard that refuses every write while a restore runs, see plugins/restoreGuard.ts
export const isRestoreRunning = () => isRestoring
