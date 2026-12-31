import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import download from '~/utils/download'
import useBackup from './useBackup'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/download')

describe('useBackup', () => {
  const reload = vi.fn()

  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    reload.mockReset()
    vi.stubGlobal('window', { location: { reload } })
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('downloads the backup as a file', async () => {
    vi.setSystemTime(new Date('2026-12-08T09:05:30.000Z'))
    const blob = new Blob(['gz'])
    vi.mocked(useApiCall).mockResolvedValue(blob)
    const { downloadBackup } = useBackup()

    expect(await downloadBackup()).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/admin/settings/backup', {
      method: 'get',
      responseType: 'blob',
    })
    expect(download).toHaveBeenCalledWith(
      blob,
      'lanloft-backup-2026-12-08-0905.tar.gz',
    )
  })

  it('saves nothing when the download failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const { downloadBackup } = useBackup()

    expect(await downloadBackup()).toBe(false)
    expect(download).not.toHaveBeenCalled()
  })

  it('posts the file as the part backup, then waits for the server and reloads', async () => {
    vi.mocked(useApiCall).mockResolvedValue({
      restoredAt: '2026-12-01T10:00:00.000Z',
      version: '1.4.0',
    })
    // down for two rounds, then it answers
    vi.mocked($fetch)
      .mockRejectedValueOnce(new Error('down'))
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue({})
    const { restoreBackup, isRestarting, backupCreatedAt } = useBackup()
    const file = new File(['gz'], 'backup.tar.gz')

    const done = restoreBackup(file)
    await vi.advanceTimersByTimeAsync(0)

    const [url, options] = vi.mocked(useApiCall).mock.calls[0]
    expect(url).toBe('/admin/settings/restore')
    const body = options.body as unknown as FormData
    expect(body.get('backup')).toBe(file)
    expect(isRestarting.value).toBe(true)
    expect(backupCreatedAt.value).toBe('2026-12-01T10:00:00.000Z')

    await vi.advanceTimersByTimeAsync(4000)
    expect($fetch).toHaveBeenCalledTimes(2)
    expect(reload).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(2000)
    expect($fetch).toHaveBeenCalledTimes(3)
    expect(vi.mocked($fetch).mock.calls[0][0]).toBe(
      'http://localhost:3000/api/admin/settings',
    )
    expect(await done).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('returns false and polls nothing when the post failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const { restoreBackup, isRestarting } = useBackup()

    expect(await restoreBackup(new File(['x'], 'b.tar.gz'))).toBe(false)
    await vi.advanceTimersByTimeAsync(10000)
    expect($fetch).not.toHaveBeenCalled()
    expect(isRestarting.value).toBe(false)
  })
})
