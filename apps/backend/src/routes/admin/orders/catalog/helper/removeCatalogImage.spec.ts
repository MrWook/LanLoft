import { beforeEach, describe, expect, it, vi } from 'vitest'
import FilesRepository from '../../../../../db/repository/Files'
import setupFastify from '../../../../../../tests/setup/setupFastify'
import removeCatalogImage from './removeCatalogImage'

const removeFile = vi.fn()

const remove = async (
  image: Parameters<typeof removeCatalogImage>[1],
): Promise<void> => {
  const fastify = await setupFastify()
  fastify.decorate('removeFile', removeFile)
  await removeCatalogImage(fastify, image)
}

describe('removeCatalogImage', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it.each([
    ['no image', null],
    ['an image without a row', { imageId: null, imagePath: '/files/cola.png' }],
  ])('should do nothing for %s', async (_, image) => {
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    await remove(image)

    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  // The file goes first, so a failed delete leaves a row that still points at it rather than a file nothing knows about
  it('should delete the file and then its row', async () => {
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    await remove({ imageId: 7, imagePath: '/files/cola.png' })

    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/cola.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    expect(removeFile.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should delete the row of an image without a path', async () => {
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    await remove({ imageId: 7, imagePath: null })

    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
  })
})
