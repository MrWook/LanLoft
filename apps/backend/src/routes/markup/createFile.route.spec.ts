import type { FastifyInstance } from 'fastify'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { MultipartFile } from '@fastify/multipart'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import registerMultipart from '../../../tests/setup/registerMultipart'
import type { ErrorBody } from '~/tests/utils/errorBody'
import FilesRepository from '../../db/repository/Files'
import createMarkupFileRoute from './createFile.route'

describe('POST /markup/file', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain strings, and the route
  // schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createMarkupFileRoute)
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    createFile.mockReset()
  })

  const postFile = async (payload: FormData) =>
    await app.inject({ method: 'POST', url: '/file', payload })

  it('should refuse an upload that does not fit before storing it', async () => {
    const form = new FormData()
    form.append(
      'file',
      new Blob(['image-bytes'], { type: 'image/png' }),
      'banner.png',
    )
    const response = await app.inject({
      method: 'POST',
      url: '/file',
      payload: form,
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('stores the uploaded file, marks it as unnamed and returns its name and id', async () => {
    const markUnreferenced = vi
      .spyOn(FilesRepository.prototype, 'markUnreferenced')
      .mockResolvedValue(undefined)
    createFile.mockResolvedValue({
      id: 7,
      filename: 'banner.png',
      filePath: '/images/banner-ab12.png',
    })

    const form = new FormData()
    form.append(
      'file',
      new Blob(['image-bytes'], { type: 'image/png' }),
      'banner.png',
    )
    const response = await postFile(form)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ filename: 'banner.png', fileId: 7 })
    expect(createFile).toHaveBeenCalledOnce()
    const [part, isFile] = createFile.mock.calls[0] as [MultipartFile, boolean?]
    // an image, which always gets a random suffix and is kept by the browser for good
    expect(isFile).toBe(false)
    expect(part.filename).toBe('banner.png')
    expect((await part.toBuffer()).toString()).toBe('image-bytes')
    // no saved text names it yet, so it goes after the grace period unless one does by then
    expect(markUnreferenced).toHaveBeenCalledExactlyOnceWith(
      ['/images/banner-ab12.png'],
      expect.any(Date) as Date,
    )
  })

  it('rejects a request without a file', async () => {
    const response = await postFile(new FormData())

    expect(response.statusCode).toBe(400)
    expect(createFile).not.toHaveBeenCalled()
  })

  it.each([
    ['a zip', 'archive.zip', 'application/zip'],
    ['an svg that claims to be a png', 'logo.svg', 'image/png'],
    ['a png extension with a text type', 'banner.png', 'text/plain'],
  ])('refuses %s before storing it', async (_name, filename, type) => {
    const form = new FormData()
    form.append('file', new Blob(['bytes'], { type }), filename)
    const response = await postFile(form)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('orderImageType')
    expect(createFile).not.toHaveBeenCalled()
  })
})
