import { afterEach, describe, expect, it } from 'vitest'
import {
  acquireRestoreLock,
  isBackupRunning,
  releaseRestoreLock,
  startBackup,
} from './restoreLock'

describe('restoreLock', () => {
  afterEach(() => {
    releaseRestoreLock()
  })

  it('counts backups until each one finished, once', () => {
    const finishFirst = startBackup()
    const finishSecond = startBackup()

    finishFirst?.()
    finishFirst?.()
    const isRunningAfterFirst = isBackupRunning()
    finishSecond?.()

    expect(isRunningAfterFirst).toBe(true)
    expect(isBackupRunning()).toBe(false)
  })

  it('starts no backup while a restore runs', () => {
    acquireRestoreLock()

    expect(startBackup()).toBeNull()
    expect(isBackupRunning()).toBe(false)
  })
})
