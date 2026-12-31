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
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import FilesRepository from '../../../db/repository/Files'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import setLogoRoute from './setLogo.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const oldLogo = { id: 7, filePath: '/files/old.png' }
// What createFile resolves for the stored logo
const storedLogo = { id: 21, filename: 'acme.png', filePath: '/files/acme.png' }

const logoForm = (filename = 'acme.png', type = 'image/png') => {
  const form = new FormData()
  form.append('logo', new Blob(['png-bytes'], { type }), filename)
  return form
}

describe('PUT /admin/sponsors/:id/logo', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain strings, and the route
  // schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  const removeFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.decorate('removeFile', removeFile)
    app.register(setLogoRoute, { prefix: '/admin/sponsors' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    createFile.mockReset()
    removeFile.mockReset()
  })

  const putLogo = async (payload: FormData = logoForm()) =>
    await app.inject({ method: 'PUT', url: '/admin/sponsors/3/logo', payload })

  it('should refuse an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/admin/sponsors/3/logo',
      payload: logoForm(),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('should need the edit permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(setLogoRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'sponsorsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should store the logo, set it and delete the old file and row', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue({
      logo: oldLogo,
    })
    createFile.mockResolvedValue(storedLogo)
    const setLogoMock = vi
      .spyOn(SponsorsRepository.prototype, 'setLogo')
      .mockResolvedValue({ logo: oldLogo })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putLogo()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ logoUrl: '/files/acme.png' })
    expect(createFile).toHaveBeenCalledWith(
      expect.objectContaining({ fieldname: 'logo', filename: 'acme.png' }),
      false,
    )
    expect(setLogoMock).toHaveBeenCalledExactlyOnceWith(3, 21)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/old.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    expect(setLogoMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should delete the logo the swap replaced, not the one read before', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue({
      logo: oldLogo,
    })
    createFile.mockResolvedValue(storedLogo)
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockResolvedValue({
      logo: { id: 8, filePath: '/files/newer.png' },
    })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    await putLogo()

    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/newer.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(8)
  })

  it('should delete nothing for a sponsor that had no logo', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue({
      logo: null,
    })
    createFile.mockResolvedValue(storedLogo)
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockResolvedValue({
      logo: null,
    })
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await putLogo()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a text file', logoForm('notes.txt', 'text/plain')],
    ['an svg that claims to be a png', logoForm('acme.svg', 'image/png')],
    ['a png extension with a text type', logoForm('acme.png', 'text/plain')],
  ])('should refuse %s with sponsorLogoType', async (_name, form) => {
    const findLogoMock = vi.spyOn(SponsorsRepository.prototype, 'findLogo')

    const response = await putLogo(form)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.sponsorLogoType)
    expect(createFile).not.toHaveBeenCalled()
    expect(findLogoMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown sponsor without storing the file', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue(null)

    const response = await putLogo()

    expect(response.statusCode).toBe(404)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('should discard the new file when the sponsor was deleted meanwhile', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue({
      logo: oldLogo,
    })
    createFile.mockResolvedValue(storedLogo)
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockResolvedValue(null)
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putLogo()

    expect(response.statusCode).toBe(404)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/acme.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('should discard the new file when the swap fails', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'findLogo').mockResolvedValue({
      logo: oldLogo,
    })
    createFile.mockResolvedValue(storedLogo)
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockRejectedValue(
      new Error('database down'),
    )
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(true)

    const response = await putLogo()

    expect(response.statusCode).toBe(500)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/acme.png')
  })
})
