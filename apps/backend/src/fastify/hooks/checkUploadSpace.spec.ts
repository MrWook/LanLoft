import { Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import { ErrorCodes } from '../errors/customErrors'
import type { StatFs } from '../../services/storage/storageUsage'
import { createCheckUploadSpace } from './checkUploadSpace'
import type { ErrorBody } from '~/tests/utils/errorBody'

const GIB = 1024 ** 3

// A 100 GiB volume with the given free space, so the reserve is 5 GiB
const diskWithFree =
  (freeBytes: number): StatFs =>
  async () => ({ bsize: 1, blocks: 100 * GIB, bavail: freeBytes })

const setupApp = async (statfs: StatFs) => {
  const handler = vi.fn(() => ({ ok: true }))
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  app.post(
    '/upload',
    {
      config: { name: 'testUpload' },
      onRequest: createCheckUploadSpace(statfs),
    },
    handler,
  )
  await app.ready()
  return { app, handler }
}

describe('checkUploadSpace', () => {
  it('refuses an upload that does not fit before the handler runs', async () => {
    const { app, handler } = await setupApp(diskWithFree(10 * GIB))

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      headers: { 'content-length': String(6 * GIB) },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(handler).not.toHaveBeenCalled()
  })

  it('lets an upload through that leaves the reserve free', async () => {
    const { app, handler } = await setupApp(diskWithFree(10 * GIB))

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      payload: { tiny: true },
    })

    expect(response.statusCode).toBe(200)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('lets an upload without Content-Length through', async () => {
    const statfs = vi.fn(diskWithFree(0))
    const { app, handler } = await setupApp(statfs)

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      headers: { 'content-type': 'application/json' },
      // a stream has no known length, so inject sends no Content-Length
      payload: Readable.from(['{}']),
    })

    expect(response.statusCode).toBe(200)
    expect(handler).toHaveBeenCalledTimes(1)
    expect(statfs).not.toHaveBeenCalled()
  })
})
