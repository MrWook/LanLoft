// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogDownloads from './DialogDownloads.vue'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import type useDownloads from '~/composables/pages/general/useDownloads'

const { apiCreate, apiEdit } = vi.hoisted(() => ({
  apiCreate: vi.fn<ReturnType<typeof useDownloads>['apiCreate']>(),
  apiEdit: vi.fn<ReturnType<typeof useDownloads>['apiEdit']>(),
}))
vi.mock('~/composables/pages/general/useDownloads', () => ({
  default: () => ({ apiCreate, apiEdit }),
}))

// The answer of the create route; the dialog only reads its id
const created = (id: number) => ({
  id,
  name: 'Game patch',
  filename: null,
  imageName: '',
})

const file = new File(['setup'], 'setup.zip', { type: 'application/zip' })
const image = new File(['image'], 'cover.png', { type: 'image/png' })

const fillForm = async () => {
  await userEvent.type(
    screen.getByLabelText('pages.downloads.dialog.name'),
    'Game patch',
  )
  await userEvent.upload(
    screen.getByLabelText('pages.downloads.dialog.file'),
    file,
  )
  await userEvent.upload(
    screen.getByLabelText('pages.downloads.dialog.image'),
    image,
  )
}

const checksum = 'a'.repeat(64)

const switchToLink = async () => {
  await userEvent.click(
    await screen.findByRole('button', {
      name: 'pages.downloads.dialog.sourceLink',
    }),
  )
}

const fillLinkForm = async (url: string) => {
  await userEvent.type(
    screen.getByLabelText('pages.downloads.dialog.name'),
    'Game patch',
  )
  await userEvent.type(screen.getByLabelText('pages.downloads.dialog.url'), url)
  await userEvent.upload(
    screen.getByLabelText('pages.downloads.dialog.image'),
    image,
  )
}

const getImagePreview = () => document.querySelector('.v-img')

const fileDownload: ListDownloadsEntry = {
  id: 3,
  name: 'Game patch',
  filePath: '/files/setup.zip',
  imagePath: '/images/cover.png',
  filename: 'setup.zip',
  imageName: 'cover.png',
  description: 'Version 2',
  url: null,
  size: 5,
  checksum: 'b'.repeat(64),
  fileSize: 5,
  fetchCount: null,
  categoryId: null,
  categoryName: null,
  gameName: null,
  isMustHave: false,
  isAgentFile: false,
  lanUrl: null,
  lanStatus: null,
}
const linkDownload: ListDownloadsEntry = {
  ...fileDownload,
  filePath: null,
  filename: null,
  url: 'smb://nas/games',
  size: 1024,
  checksum: null,
  fileSize: null,
}

describe('DialogDownloads', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiEdit.mockReset()
  })

  it('should show an empty form', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.downloads.dialog.header'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue('')
    expect(
      screen.getByLabelText('pages.downloads.dialog.description'),
    ).toHaveValue('')
    expect(
      screen.getByRole('button', { name: 'form.submit' }),
    ).toBeInTheDocument()
    expect(getImagePreview()).toBeNull()
  })

  it('should only accept images for the image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    expect(
      await screen.findByLabelText('pages.downloads.dialog.image'),
    ).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp')
  })

  it('should show the typed size in a readable unit', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()

    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.size'),
      '1073741824',
    )

    expect(await screen.findByText('1 GiB')).toBeInTheDocument()
  })

  it('should show that the file uploads while the dialog saves', async () => {
    const pending = Promise.withResolvers<ReturnType<typeof created>>()
    apiCreate.mockReturnValue(pending.promise)
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await screen.findByText('pages.downloads.dialog.header')
    expect(screen.queryByTestId('download-uploading')).not.toBeInTheDocument()

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(await screen.findByTestId('download-uploading')).toHaveTextContent(
      'pages.downloads.dialog.uploading',
    )
    pending.resolve(created(6))
    await waitFor(() => {
      expect(screen.queryByTestId('download-uploading')).not.toBeInTheDocument()
    })
  })

  it('should publish a loose file of the agent with a name and an image only', async () => {
    apiCreate.mockResolvedValue(created(7))
    renderComponent(DialogDownloads, {
      props: {
        modelValue: true,
        agentFile: { name: 'patch.zip', size: 2048 },
      },
    })

    expect(await screen.findByTestId('agent-file')).toHaveTextContent(
      'pages.downloads.dialog.agentFile',
    )
    expect(
      screen.queryByLabelText('pages.downloads.dialog.file'),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue(
      'patch',
    )
    await userEvent.upload(
      screen.getByLabelText('pages.downloads.dialog.image'),
      image,
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(apiCreate).toHaveBeenCalledWith({
        name: 'patch',
        description: '',
        image,
        agentFile: { name: 'patch.zip', size: 2048 },
      })
    })
  })

  it('should require name, file and image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      3,
    )
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should preview the selected image', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    await userEvent.upload(
      await screen.findByLabelText('pages.downloads.dialog.image'),
      image,
    )

    await waitFor(() => {
      expect(getImagePreview()).not.toBeNull()
    })
  })

  it('should create the download, emit it and close', async () => {
    apiCreate.mockResolvedValue(created(6))
    const view = renderComponent(DialogDownloads, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'Game patch',
      description: '',
      file,
      image,
    })
    expect(view.emitted('save')).toEqual([
      [{ name: 'Game patch', description: '', file, image, id: 6 }],
    ])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue('')
    expect(getImagePreview()).toBeNull()
  })

  it('should create the download with the optional description and reset it', async () => {
    apiCreate.mockResolvedValue(created(6))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.description'),
      'Needed for the tournament',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Needed for the tournament' }),
    )
    expect(
      screen.getByLabelText('pages.downloads.dialog.description'),
    ).toHaveValue('')
  })

  it('should show only the file field for an upload', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })

    expect(
      await screen.findByLabelText('pages.downloads.dialog.file'),
    ).toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.downloads.dialog.url'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.downloads.dialog.size'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.downloads.dialog.checksum'),
    ).not.toBeInTheDocument()
  })

  it('should show only the link fields in link mode', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()

    expect(
      screen.getByLabelText('pages.downloads.dialog.url'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('pages.downloads.dialog.size'),
    ).toBeInTheDocument()
    expect(
      screen.getByLabelText('pages.downloads.dialog.checksum'),
    ).toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.downloads.dialog.file'),
    ).not.toBeInTheDocument()
  })

  it('should create a link download without a file', async () => {
    apiCreate.mockResolvedValue(created(7))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()

    await fillLinkForm('https://example.com/map.zip')
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.size'),
      '1024',
    )
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.checksum'),
      checksum,
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'Game patch',
      description: '',
      url: 'https://example.com/map.zip',
      size: '1024',
      checksum,
      image,
    })
  })

  it('should send no file after switching from an upload to a link', async () => {
    apiCreate.mockResolvedValue(created(7))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await screen.findByText('pages.downloads.dialog.header')
    await userEvent.upload(
      screen.getByLabelText('pages.downloads.dialog.file'),
      file,
    )

    await switchToLink()
    await fillLinkForm('https://example.com/map.zip')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'Game patch',
      description: '',
      url: 'https://example.com/map.zip',
      size: '',
      checksum: '',
      image,
    })
  })

  it('should send no link after switching back to an upload', async () => {
    apiCreate.mockResolvedValue(created(6))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.url'),
      'https://example.com/map.zip',
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.downloads.dialog.sourceFile' }),
    )
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      name: 'Game patch',
      description: '',
      file,
      image,
    })
  })

  it('should accept a UNC path and leave size and checksum empty', async () => {
    apiCreate.mockResolvedValue(created(7))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()

    await fillLinkForm('\\\\server\\share\\maps')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
  })

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'example.com/file'])(
    'should reject the link %s',
    async (url) => {
      renderComponent(DialogDownloads, { props: { modelValue: true } })
      await switchToLink()

      await fillLinkForm(url)
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      expect(
        await screen.findByText('pages.downloads.dialog.urlInvalid'),
      ).toBeInTheDocument()
      expect(apiCreate).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['refuse', 2049],
    ['accept', 2048],
  ])('should %s a link of %i characters', async (outcome, length) => {
    apiCreate.mockResolvedValue(created(7))
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()
    const prefix = 'https://example.com/'

    await fillLinkForm(prefix)
    // pasted, as typing a link of 2000 characters takes too long
    await userEvent.click(screen.getByLabelText('pages.downloads.dialog.url'))
    await userEvent.paste('a'.repeat(length - prefix.length))
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    if (outcome === 'refuse') {
      expect(
        await screen.findByText('pages.downloads.dialog.urlTooLong'),
      ).toBeInTheDocument()
      expect(apiCreate).not.toHaveBeenCalled()
    } else {
      await waitFor(() => {
        expect(apiCreate).toHaveBeenCalledOnce()
      })
      expect(apiCreate.mock.calls[0][0].url).toHaveLength(length)
    }
  })

  it('should reject a size that is not a whole number and a bad checksum', async () => {
    renderComponent(DialogDownloads, { props: { modelValue: true } })
    await switchToLink()

    await fillLinkForm('https://example.com/map.zip')
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.size'),
      '1.5',
    )
    await userEvent.type(
      screen.getByLabelText('pages.downloads.dialog.checksum'),
      'abc',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('pages.downloads.dialog.sizeInvalid'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('pages.downloads.dialog.checksumInvalid'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('should stay open when creating fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogDownloads, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.downloads.dialog.header')

    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue(
      'Game patch',
    )
  })

  describe('edit', () => {
    it('should fill the form from the download and keep its files', async () => {
      apiEdit.mockResolvedValue({ id: 3, name: 'Game patch 2' })
      const view = renderComponent(DialogDownloads, {
        props: { modelValue: true, data: fileDownload },
      })

      expect(
        await screen.findByText('pages.downloads.dialog.editHeader'),
      ).toBeInTheDocument()
      expect(screen.getByLabelText('pages.downloads.dialog.name')).toHaveValue(
        'Game patch',
      )
      expect(
        screen.getByLabelText('pages.downloads.dialog.description'),
      ).toHaveValue('Version 2')
      expect(screen.getByTestId('current-image')).toBeInTheDocument()

      await userEvent.type(
        screen.getByLabelText('pages.downloads.dialog.name'),
        ' 2',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiEdit).toHaveBeenCalledExactlyOnceWith(3, {
        name: 'Game patch 2',
        description: 'Version 2',
        file: null,
        image: null,
      })
      expect(apiCreate).not.toHaveBeenCalled()
      expect(view.emitted('edit')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should open a link in link mode with its fields', async () => {
      apiEdit.mockResolvedValue({ id: 3, name: 'Game patch' })
      renderComponent(DialogDownloads, {
        props: { modelValue: true, data: linkDownload },
      })

      expect(
        await screen.findByLabelText('pages.downloads.dialog.url'),
      ).toHaveValue('smb://nas/games')
      expect(screen.getByLabelText('pages.downloads.dialog.size')).toHaveValue(
        '1024',
      )

      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiEdit).toHaveBeenCalledExactlyOnceWith(3, {
        name: 'Game patch',
        description: 'Version 2',
        url: 'smb://nas/games',
        size: '1024',
        checksum: '',
        image: null,
      })
    })

    it('should require a file when a link becomes an upload', async () => {
      renderComponent(DialogDownloads, {
        props: { modelValue: true, data: linkDownload },
      })

      await userEvent.click(
        await screen.findByRole('button', {
          name: 'pages.downloads.dialog.sourceFile',
        }),
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(
        await screen.findAllByText('form.validation.required'),
      ).toHaveLength(1)
      expect(apiEdit).not.toHaveBeenCalled()
    })

    it('should stay open when the edit fails', async () => {
      apiEdit.mockResolvedValue(null)
      const view = renderComponent(DialogDownloads, {
        props: { modelValue: true, data: fileDownload },
      })

      await userEvent.click(
        await screen.findByRole('button', { name: 'form.edit' }),
      )

      expect(apiEdit).toHaveBeenCalledOnce()
      expect(view.emitted('edit')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
    })
  })

  // The page opens the same download again without changing data, which a watch on data alone would miss.
  it('should drop a cancelled edit when the same download opens again', async () => {
    const view = renderComponent(DialogDownloads, {
      props: { modelValue: true, data: fileDownload },
    })
    await userEvent.type(
      await screen.findByLabelText('pages.downloads.dialog.name'),
      ' 2',
    )

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(
      await screen.findByLabelText('pages.downloads.dialog.name'),
    ).toHaveValue('Game patch')
  })
})
