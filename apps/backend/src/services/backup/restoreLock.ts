// One restore at a time: a second one would extract and import over the first. A restore that succeeded keeps the lock,
// as the server restarts right after it and a request in that gap must not restore on top of it. So does one that
// stopped after it dropped the tables, which restarts the server as well.
let isRestoring = false
// The backups and database exports of this process that are reading the database and the uploads right now. A
// restore drops the tables they dump and removes the snapshot a backup tars, so neither starts while the other runs.
// A backup of the CLI runs in a process of its own and is not counted.
let runningBackups = 0

export const acquireRestoreLock = (): boolean => {
  if (isRestoring) {
    return false
  }
  isRestoring = true
  return true
}

export const releaseRestoreLock = (): void => {
  isRestoring = false
}

// Read by the guard that refuses every write while a restore runs, see plugins/restoreGuard.ts
export const isRestoreRunning = (): boolean => isRestoring

export const isBackupRunning = (): boolean => runningBackups > 0

// Counts a backup or an export as running until the returned release is called (once, in a finally), or answers null
// while a restore runs. Checked and counted in one synchronous step, so a restore can't start in between.
export const startBackup = (): (() => void) | null => {
  if (isRestoring) {
    return null
  }
  runningBackups += 1
  const release = { isReleased: false }
  return () => {
    if (release.isReleased) {
      return
    }
    release.isReleased = true
    runningBackups -= 1
  }
}
