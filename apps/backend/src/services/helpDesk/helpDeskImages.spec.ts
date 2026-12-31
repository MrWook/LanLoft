import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pluginMultipart from '@fastify/multipart'
import { HELP_DESK_IMAGE_MAX_BYTES } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin from '../../fastify/plugins/createFile'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import {
  isMultipartFile,
  removeHelpDeskImages,
  storeHelpDeskImage,
} from './helpDeskImages'
import type { ErrorBody } from '~/tests/utils/errorBody'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0])
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBP'),
])

describe('helpDeskImages', () => {
  let uploadPath: string

  beforeEach(() => {
    uploadPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    vi.spyOn(FilesRepository.prototype, 'create').mockImplementation(
      async (data) => ({ id: 31, ...data }),
    )
  })

  afterEach(() => {
    fs.rmSync(uploadPath, { recursive: true, force: true })
  })

  const setupApp = async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath }))
    await app.register(createFilePlugin)
    await app.register(pluginMultipart, {
      limits: { fileSize: Infinity },
      attachFieldsToBody: true,
      onFile(part) {
        return app.receiveUpload(this, part)
      },
    })
    app.post(
      '/store',
      { schema: { consumes: ['multipart/form-data'] } },
      async (request) => {
        // the test route reads the part like the real ones
        const image: unknown =
          typeof request.body === 'object' && request.body !== null
            ? Reflect.get(request.body, 'image')
            : undefined
        if (!isMultipartFile(image)) {
          throw new Error('The request holds no picture')
        }
        return await storeHelpDeskImage(app, image)
      },
    )
    return app
  }

  const store = async (content: Buffer, filename = 'photo.png') => {
    const app = await setupApp()
    const form = new FormData()
    form.append('image', new Blob([content]), filename)
    return await app.inject({ method: 'POST', url: '/store', payload: form })
  }

  const storedFiles = () =>
    fs.readdirSync(path.join(uploadPath, '.private', 'help-desk'))

  it.each([
    ['a PNG', PNG, '.png'],
    ['a JPEG', JPEG, '.jpg'],
    ['a WebP', WEBP, '.webp'],
  ])(
    'stores %s under a random name outside the public folders',
    async (_label, content, extension) => {
      const response = await store(content, 'my holiday.gif')

      expect(response.statusCode).toBe(200)
      const { fileId, path: storedPath } = response.json<{
        fileId: number
        path: string
      }>()
      expect(fileId).toBe(31)
      expect(storedPath).toMatch(
        new RegExp(`^/\\.private/help-desk/[0-9a-f-]{36}\\${extension}$`),
      )
      expect(fs.readFileSync(path.join(uploadPath, storedPath))).toEqual(
        content,
      )
      expect(storedFiles()).toHaveLength(1)
    },
  )

  it('refuses a file that is not an image by its bytes', async () => {
    const response = await store(Buffer.from('<svg onload="alert(1)"/>'))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderImageType)
    expect(storedFiles()).toEqual([])
  })

  it('refuses a picture over 8 MiB with 413', async () => {
    const response = await store(
      Buffer.concat([PNG, Buffer.alloc(HELP_DESK_IMAGE_MAX_BYTES)]),
    )

    expect(response.statusCode).toBe(413)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskImageTooLarge,
    )
    expect(storedFiles()).toEqual([])
  })

  it('takes the file back when the file row cannot be written', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockRejectedValue(
      new Error('down'),
    )

    const response = await store(PNG)

    expect(response.statusCode).toBe(500)
    expect(storedFiles()).toEqual([])
  })

  it('removes the files of the given paths and skips a missing one', async () => {
    const app = await setupApp()
    const folder = path.join(uploadPath, '.private', 'help-desk')
    fs.writeFileSync(path.join(folder, 'a.png'), 'a')
    fs.writeFileSync(path.join(folder, 'b.png'), 'b')

    await removeHelpDeskImages(app, [
      '/.private/help-desk/a.png',
      '/.private/help-desk/gone.png',
    ])

    expect(storedFiles()).toEqual(['b.png'])
  })

  // The archive removes the images of the screen's panels with it too, so the log names no help desk.
  it('logs a file it cannot remove with a neutral message and goes on', async () => {
    const app = await setupApp()
    const failure = new Error('EACCES')
    const removeMock = vi
      .spyOn(app, 'removeFile')
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined)
    const errorMock = vi.spyOn(app.log, 'error')

    await removeHelpDeskImages(app, [
      '/.private/help-desk/a.png',
      '/screen-panels/b.png',
    ])

    expect(removeMock).toHaveBeenCalledTimes(2)
    expect(errorMock).toHaveBeenCalledExactlyOnceWith(
      { err: failure },
      'Could not delete a stored picture',
    )
  })
})
