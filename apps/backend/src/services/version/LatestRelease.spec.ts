import { describe, expect, it, vi } from 'vitest'
import LatestRelease from './LatestRelease'

const HOUR = 60 * 60 * 1000
const URL = 'https://api.github.com/repos/MrWook/LanLoft/releases/latest'

const okAnswer = (tag: string) =>
  ({ ok: true, json: async () => ({ tag_name: tag }) }) as Response

const setup = (fetchMock = vi.fn().mockResolvedValue(okAnswer('v1.5.0'))) => {
  let time = 0
  const log = { info: vi.fn() }
  const release = new LatestRelease({
    fetch: fetchMock,
    now: () => time,
    log,
  })
  return {
    release,
    fetchMock,
    log,
    advance: (ms: number) => {
      time += ms
    },
  }
}

describe('LatestRelease', () => {
  it('should answer the version of the latest release without the v', async () => {
    const { release, fetchMock } = setup()

    expect(await release.find()).toBe('1.5.0')
    expect(fetchMock.mock.calls[0][0]).toBe(URL)
  })

  it('should not fetch again within 6 hours of a success', async () => {
    const { release, fetchMock, advance } = setup()

    await release.find()
    advance(6 * HOUR - 1)
    expect(await release.find()).toBe('1.5.0')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    advance(1)
    await release.find()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('should answer null for a rejected fetch and not retry within an hour', async () => {
    const { release, fetchMock, advance, log } = setup(
      vi.fn().mockRejectedValue(new Error('offline')),
    )

    expect(await release.find()).toBeNull()
    advance(HOUR - 1)
    expect(await release.find()).toBeNull()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(log.info).toHaveBeenCalledTimes(1)
    advance(1)
    await release.find()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(log.info).toHaveBeenCalledTimes(2)
  })

  it('should answer null for a non-ok answer and not retry within an hour', async () => {
    const { release, fetchMock, advance } = setup(
      vi.fn().mockResolvedValue({ ok: false, status: 403 }),
    )

    expect(await release.find()).toBeNull()
    advance(HOUR - 1)
    await release.find()

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('should abort the request after 3 seconds', async () => {
    const { release, fetchMock } = setup()

    await release.find()

    const init = fetchMock.mock.calls[0][1]
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.signal.aborted).toBe(false)
  })
})
