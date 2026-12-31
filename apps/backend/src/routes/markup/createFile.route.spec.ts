import { describe, expect, it, vi } from 'vitest'
import type { MultipartFile } from '@fastify/multipart'
import setupFastify from '../../../tests/setup/setupFastify'
import registerMultipart from '../../../tests/setup/registerMultipart'
import createMarkupFileRoute from './createFile.route'

describe('POST /markup/file', () => {
  it('stores the uploaded file and returns its name and id', async () => {
    const createFile = vi
      .fn()
      .mockResolvedValue({ id: 7, filename: 'banner.png' })

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createMarkupFileRoute)

    const form = new FormData()
    form.append('file', new Blob(['image-bytes']), 'banner.png')
    const response = await app.inject({
      method: 'POST',
      url: '/file',
      payload: form,
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ filename: 'banner.png', fileId: 7 })
    expect(createFile).toHaveBeenCalledOnce()
    const [part, isFile] = createFile.mock.calls[0] as [MultipartFile, boolean?]
    // an image, which always gets a random suffix and is kept by the browser for good
    expect(isFile).toBe(false)
    expect(part.filename).toBe('banner.png')
    expect((await part.toBuffer()).toString()).toBe('image-bytes')
  })

  it('rejects a request without a file', async () => {
    const createFile = vi.fn()

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createMarkupFileRoute)

    const response = await app.inject({
      method: 'POST',
      url: '/file',
      payload: new FormData(),
    })

    expect(response.statusCode).toBe(400)
    expect(createFile).not.toHaveBeenCalled()
  })
})
