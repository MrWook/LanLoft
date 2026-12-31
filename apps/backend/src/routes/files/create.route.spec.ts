import { describe, expect, it, vi } from 'vitest'
import type { MultipartFile } from '@fastify/multipart'
import setupFastify from '../../../tests/setup/setupFastify'
import registerMultipart from '../../../tests/setup/registerMultipart'
import createFileRoute from './create.route'

describe('POST /files', () => {
  it('should store the uploaded file', async () => {
    const createFile = vi
      .fn()
      .mockResolvedValue({ id: 7, filename: 'banner.png' })

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createFileRoute, { prefix: '/files' })

    const form = new FormData()
    form.append('file', new Blob(['image-bytes']), 'banner.png')
    const response = await app.inject({
      method: 'POST',
      url: '/files',
      payload: form,
    })

    expect(response.statusCode).toBe(200)
    // stored as a regular file, i.e. without the `isFile = false` image flag
    expect(createFile).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ fieldname: 'file', filename: 'banner.png' }),
    )
    const [part] = createFile.mock.calls[0] as [MultipartFile]
    expect((await part.toBuffer()).toString()).toBe('image-bytes')
  })

  it('should reject a request without a file', async () => {
    const createFile = vi.fn()

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createFileRoute, { prefix: '/files' })

    const response = await app.inject({
      method: 'POST',
      url: '/files',
      payload: new FormData(),
    })

    expect(response.statusCode).toBe(400)
    expect(createFile).not.toHaveBeenCalled()
  })
})
