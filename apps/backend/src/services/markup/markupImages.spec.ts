import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import getDrizzleClient from '~/tests/setup/getDrizzleClient'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import FilesRepository from '../../db/repository/Files'
import {
  findDroppedImagePaths,
  findMarkupImagePaths,
  findPartyTextImagePaths,
  removeUnusedMarkupImages,
} from './markupImages'

describe('findMarkupImagePaths', () => {
  it('should find the stored paths of the pasted images, old and new', () => {
    const text = [
      '# Title',
      '![image.png](/public/images/image-ab12.png)',
      'Inline ![](/public/files/old.jpg "title") and a link [doc](/public/files/doc.pdf).',
      '<img src="/public/images/html.webp">',
    ].join('\n')

    expect([...findMarkupImagePaths(text)]).toEqual([
      '/images/image-ab12.png',
      '/files/old.jpg',
      '/files/doc.pdf',
      '/images/html.webp',
    ])
  })

  it('should name a path once, without its query or hash', () => {
    const text =
      '![a](/public/images/a.png) ![b](/public/images/a.png?v=2) ![c](/public/images/a.png#x)'

    expect([...findMarkupImagePaths(text)]).toEqual(['/images/a.png'])
  })

  it('should find nothing in an empty text or one without uploads', () => {
    expect(findMarkupImagePaths(null).size).toBe(0)
    expect(findMarkupImagePaths(undefined).size).toBe(0)
    expect(
      findMarkupImagePaths('![](https://example.com/a.png) /public/eti/x.png')
        .size,
    ).toBe(0)
  })
})

describe('findDroppedImagePaths', () => {
  it('should answer the images the old text named and the new one does not', () => {
    const before = '![](/public/images/a.png) ![](/public/images/b.png)'
    const after = '![](/public/images/b.png) ![](/public/images/c.png)'

    expect(findDroppedImagePaths(before, after)).toEqual(['/images/a.png'])
  })

  it('should answer nothing without an old text', () => {
    expect(findDroppedImagePaths(null, '![](/public/images/a.png)')).toEqual([])
  })
})

describe('removeUnusedMarkupImages', () => {
  const removeFile = vi.fn<(storedPath: string) => Promise<void>>()
  const setup = async () => {
    const app = await setupFastify()
    app.decorate('removeFile', removeFile)
    return { app, errorMock: vi.spyOn(app.log, 'error') }
  }

  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should remove the file of an image no text names any more', async () => {
    const removeUnreferenced = vi
      .spyOn(FilesRepository.prototype, 'removeUnreferenced')
      .mockImplementation(async (path) => path === '/images/a.png')

    const { app } = await setup()

    await removeUnusedMarkupImages(app, [
      '/images/a.png',
      '/images/kept.png',
      '/images/a.png',
    ])

    expect(removeUnreferenced).toHaveBeenCalledTimes(2)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/a.png')
  })

  it('should log a failure and go on with the next image', async () => {
    vi.spyOn(FilesRepository.prototype, 'removeUnreferenced').mockResolvedValue(
      true,
    )
    removeFile
      .mockRejectedValueOnce(new Error('busy'))
      .mockResolvedValueOnce(undefined)

    const { app, errorMock } = await setup()

    await removeUnusedMarkupImages(app, ['/images/a.png', '/images/b.png'])

    expect(removeFile).toHaveBeenCalledTimes(2)
    expect(errorMock).toHaveBeenCalledOnce()
  })
})

describe('findPartyTextImagePaths', () => {
  it('should read the images the texts of the party name', async () => {
    const drizzleSetup = await getDrizzleClient()
    // The feedback, whose spec counts no rows, stands for the texts of the party
    const feedback = new FeedbackTestRepository(drizzleSetup.db)
    const name = randomUUID()
    const entry = await feedback.seedEntry({
      feedback: `Seats ![](/public/images/${name}.png)`,
    })
    try {
      const paths = await findPartyTextImagePaths(drizzleSetup.db)

      expect(paths).toContain(`/images/${name}.png`)
    } finally {
      await feedback.deleteEntry(entry.id)
      await drizzleSetup.stop()
    }
  })
})
