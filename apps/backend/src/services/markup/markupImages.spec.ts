import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import getDrizzleClient from '~/tests/setup/getDrizzleClient'
import FeedbackTestRepository from '~/tests/db/repositories/FeedbackTest'
import FilesRepository from '../../db/repository/Files'
import { acquireRestoreLock, releaseRestoreLock } from '../backup/restoreLock'
import {
  findDroppedImagePaths,
  findMarkupImagePaths,
  findPartyTextImagePaths,
  markUnnamedMarkupImages,
  removeMarkedMarkupImages,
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

describe('markUnnamedMarkupImages', () => {
  it('should mark every image once, with the given time', async () => {
    const markUnreferenced = vi
      .spyOn(FilesRepository.prototype, 'markUnreferenced')
      .mockResolvedValue(undefined)
    const app = await setupFastify()
    const now = new Date('2026-12-29T12:00:00Z')

    await markUnnamedMarkupImages(
      app,
      ['/images/a.png', '/images/b.png', '/images/a.png'],
      now,
    )

    expect(markUnreferenced).toHaveBeenCalledExactlyOnceWith(
      ['/images/a.png', '/images/b.png'],
      now,
    )
  })

  it('should only log a failure, as the text is saved already', async () => {
    vi.spyOn(FilesRepository.prototype, 'markUnreferenced').mockRejectedValue(
      new Error('gone away'),
    )
    const app = await setupFastify()
    const errorMock = vi.spyOn(app.log, 'error')

    await expect(
      markUnnamedMarkupImages(app, ['/images/a.png']),
    ).resolves.toBeUndefined()
    expect(errorMock).toHaveBeenCalledOnce()
  })
})

describe('removeMarkedMarkupImages', () => {
  const removeFile = vi.fn<(storedPath: string) => Promise<void>>()
  const cutoff = new Date('2026-12-28T12:00:00Z')
  const setup = async () => {
    const app = await setupFastify()
    app.decorate('removeFile', removeFile)
    return { app, errorMock: vi.spyOn(app.log, 'error') }
  }

  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should remove the file of a marked image no text names and clear the mark of a named one', async () => {
    const findMarkedSince = vi
      .spyOn(FilesRepository.prototype, 'findMarkedSince')
      .mockResolvedValue(['/images/a.png', '/images/kept.png'])
    vi.spyOn(
      FilesRepository.prototype,
      'removeUnreferenced',
    ).mockImplementation(async (path) => path === '/images/a.png')
    const clearMark = vi
      .spyOn(FilesRepository.prototype, 'clearMark')
      .mockResolvedValue(undefined)
    const { app } = await setup()

    await removeMarkedMarkupImages(app, cutoff)

    expect(findMarkedSince).toHaveBeenCalledExactlyOnceWith(cutoff)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/a.png')
    expect(clearMark).toHaveBeenCalledExactlyOnceWith(
      '/images/kept.png',
      cutoff,
    )
  })

  it('should log a failure and go on with the next image', async () => {
    vi.spyOn(FilesRepository.prototype, 'findMarkedSince').mockResolvedValue([
      '/images/a.png',
      '/images/b.png',
    ])
    vi.spyOn(FilesRepository.prototype, 'removeUnreferenced').mockResolvedValue(
      true,
    )
    removeFile
      .mockRejectedValueOnce(new Error('busy'))
      .mockResolvedValueOnce(undefined)
    const { app, errorMock } = await setup()

    await removeMarkedMarkupImages(app, cutoff)

    expect(removeFile).toHaveBeenCalledTimes(2)
    expect(errorMock).toHaveBeenCalledOnce()
  })

  it('should remove nothing while a restore runs', async () => {
    const findMarkedSince = vi.spyOn(
      FilesRepository.prototype,
      'findMarkedSince',
    )
    const { app } = await setup()
    acquireRestoreLock()
    try {
      await removeMarkedMarkupImages(app, cutoff)
    } finally {
      releaseRestoreLock()
    }

    expect(findMarkedSince).not.toHaveBeenCalled()
    expect(removeFile).not.toHaveBeenCalled()
  })

  it('should stop at the next image once a restore started during the sweep', async () => {
    vi.spyOn(FilesRepository.prototype, 'findMarkedSince').mockResolvedValue([
      '/images/a.png',
      '/images/b.png',
    ])
    vi.spyOn(FilesRepository.prototype, 'removeUnreferenced').mockResolvedValue(
      true,
    )
    removeFile.mockImplementationOnce(async () => {
      acquireRestoreLock()
    })
    const { app } = await setup()
    try {
      await removeMarkedMarkupImages(app, cutoff)
    } finally {
      releaseRestoreLock()
    }

    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/a.png')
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
