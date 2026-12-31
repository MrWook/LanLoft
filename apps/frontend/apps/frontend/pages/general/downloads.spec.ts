// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { type ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useDownloads from '~/composables/pages/general/useDownloads'
import pollInterval from '~/utils/pollInterval'
import Downloads from './downloads.vue'

vi.mock('~/composables/pages/general/useDownloads', () => ({
  default: vi.fn(),
}))

const downloads: ListDownloadsEntry[] = [
  {
    id: 1,
    name: 'Map Pack',
    filePath: '/files/maps.zip',
    imagePath: '/files/maps.png',
    filename: 'maps.zip',
    imageName: 'maps.png',
    description: 'All maps of the tournament',
    fileSize: 12_345_678,
    url: null,
    size: 12_345_678,
    checksum: null,
  },
  {
    id: 2,
    name: 'Voice Client',
    filePath: '/files/voice.exe',
    imagePath: '/files/voice.png',
    filename: 'voice.exe',
    imageName: 'voice.png',
    description: null,
    fileSize: null,
    url: null,
    size: null,
    checksum: null,
  },
]

// Shows whether the page opened the dialog and lets a test emit its events
const DialogDownloads = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const edit = () => {
      emit('edit')
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-downloads' }, [
            h('button', { onClick: save }, 'dialog save'),
            h('button', { onClick: edit }, 'dialog edit'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToDelete?: boolean
}

const mockDownloads = (permissions: Permissions = {}) => {
  const $downloads = {
    apiList: vi.fn().mockResolvedValue(downloads),
    apiCreate: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({}),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }
  vi.mocked(useDownloads).mockReturnValue($downloads)
  return $downloads
}

const renderPage = () =>
  renderAsyncComponent(Downloads, {
    global: {
      mocks: {
        // with the parameters, so the specs see what the page puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
      stubs: {
        DialogDownloads,
        // VImg only renders the <img> once it is scrolled into view
        ImageWithFallback: { render: () => h('img') },
      },
    },
  })

const getDownloadWidget = (name: string) => {
  return screen.getByText(name).closest<HTMLElement>('.widget')!
}

const deleteDownload = async (name: string) => {
  await userEvent.click(
    within(getDownloadWidget(name)).getByTestId('button-delete'),
  )
  await userEvent.click(
    await screen.findByRole('button', { name: 'form.delete' }),
  )
}

describe('downloads page', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', async () => {
    mockDownloads()

    await renderPage()

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.general.downloads' })
  })

  it('should link the file of every download below the public url', async () => {
    mockDownloads()

    await renderPage()

    const link = within(getDownloadWidget('Voice Client')).getByTestId(
      'download-link',
    )
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/public/files/voice.exe',
    )
    expect(link).toHaveAttribute('download', 'voice.exe')
    expect(screen.getAllByTestId('download-link')).toHaveLength(2)
  })

  it('should link the file from the preview image of a download', async () => {
    mockDownloads()

    await renderPage()

    const link = within(getDownloadWidget('Map Pack')).getByTestId(
      'download-image-link',
    )
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/public/files/maps.zip',
    )
    expect(link).toHaveAttribute('download', 'maps.zip')
    expect(link).toHaveAccessibleName(
      'pages.downloads.downloadName {"name":"Map Pack"}',
    )
    expect(within(link).getByTestId('preview-image')).toBeInTheDocument()
  })

  it('should show the file size of a download on its button', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('download-link'),
    ).toHaveTextContent('pages.downloads.downloadWithSize {"size":"12,3 MB"}')
  })

  it('should show the button without a size when the file size is unknown', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Voice Client')).getByTestId('download-link'),
    ).toHaveTextContent(/^pages\.downloads\.download$/)
  })

  it('should show the description of a download that has one', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('download-description'),
    ).toHaveTextContent('All maps of the tournament')
    expect(
      within(getDownloadWidget('Voice Client')).queryByTestId(
        'download-description',
      ),
    ).not.toBeInTheDocument()
  })

  it('should show the preview image of a download', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('preview-image'),
    ).toHaveAttribute('src', 'http://localhost:3000/public/files/maps.png')
  })

  it('should render a hint without downloads', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([])

    await renderPage()

    expect(screen.getByText('pages.downloads.noDownloads')).toBeInTheDocument()
  })

  it('should not render the hint while downloads exist', async () => {
    mockDownloads()

    await renderPage()

    expect(
      screen.queryByText('pages.downloads.noDownloads'),
    ).not.toBeInTheDocument()
  })

  it('should reload the downloads every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $downloads = mockDownloads()
    await renderPage()
    $downloads.apiList.mockResolvedValue([downloads[1]])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($downloads.apiList).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Map Pack')).not.toBeInTheDocument()
  })

  it('should reload the downloads on a live update', async () => {
    const $downloads = mockDownloads()
    await renderPage()
    $downloads.apiList.mockResolvedValue([downloads[1]])

    publishLiveUpdate(LiveUpdateTopic.DOWNLOADS)
    await flushPromises()

    expect($downloads.apiList).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Map Pack')).not.toBeInTheDocument()
  })

  it('should not show any actions without permissions', async () => {
    mockDownloads()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it('should show a delete button for every download with permission', async () => {
    mockDownloads({ isAllowedToDelete: true })

    await renderPage()

    expect(screen.getAllByTestId('button-delete')).toHaveLength(2)
  })

  it('should open the dialog to add a download', async () => {
    mockDownloads({ isAllowedToAdd: true })
    await renderPage()
    expect(screen.queryByTestId('dialog-downloads')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-downloads')).toBeInTheDocument()
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the downloads after the %s',
    async (button) => {
      const $downloads = mockDownloads({ isAllowedToAdd: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect($downloads.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should show the delete button in the header, away from the download button', async () => {
    mockDownloads({ isAllowedToDelete: true })
    await renderPage()

    const widget = getDownloadWidget('Map Pack')
    const deleteButton = within(widget).getByTestId('button-delete')
    expect(within(widget).getByTestId('widget-header')).toContainElement(
      deleteButton,
    )
    expect(
      within(widget).getByTestId('widget-content-action'),
    ).not.toContainElement(deleteButton)
  })

  it('should name the download in the delete confirmation', async () => {
    mockDownloads({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getDownloadWidget('Map Pack')).getByTestId('button-delete'),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Map Pack',
    })
  })

  it('should delete a download after confirming and reload the downloads', async () => {
    const $downloads = mockDownloads({ isAllowedToDelete: true })
    await renderPage()

    await deleteDownload('Voice Client')

    expect($downloads.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($downloads.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not reload the downloads when deleting fails', async () => {
    const $downloads = mockDownloads({ isAllowedToDelete: true })
    $downloads.apiDelete.mockResolvedValue(null)
    await renderPage()

    await deleteDownload('Voice Client')

    expect($downloads.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($downloads.apiList).toHaveBeenCalledTimes(1)
  })
})
