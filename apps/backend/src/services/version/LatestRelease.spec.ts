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
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const { release, fetchMock } = setup()

    await release.find()

    expect(timeout).toHaveBeenCalledWith(3000)
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBe(
      timeout.mock.results[0].value,
    )
    timeout.mockRestore()
  })

  it('should ask GitHub once for calls at the same time', async () => {
    const { release, fetchMock } = setup()

    const versions = await Promise.all([release.find(), release.find()])

    expect(versions).toEqual(['1.5.0', '1.5.0'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('should answer null for an answer without a tag', async () => {
    const { release } = setup(
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }),
    )

    expect(await release.find()).toBeNull()
  })
})
