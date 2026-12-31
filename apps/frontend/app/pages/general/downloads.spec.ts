// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, type PropType } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { AgentStatusPayload } from '@repo/shared/src/api/general/downloads/agent/agentStatus.schema'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useDownloads from '~/composables/pages/general/useDownloads'
import useDownloadCategories from '~/composables/pages/general/useDownloadCategories'
import pollInterval from '~/utils/pollInterval'
import Downloads from './downloads.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/general/useDownloads', () => ({
  default: vi.fn(),
}))
vi.mock('~/composables/pages/general/useDownloadCategories', () => ({
  default: vi.fn(),
}))
const { copy } = vi.hoisted(() => ({ copy: vi.fn() }))
vi.mock('~/composables/utils/useCopy', () => ({
  default: () => ({ copy }),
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
    size: 1_610_612_736,
    checksum: 'a'.repeat(64),
    fetchCount: null,
    categoryId: null,
    categoryName: null,
    categoryPosition: null,
    gameName: null,
    isMustHave: false,
    isAgentFile: false,
    lanUrl: null,
    lanStatus: null,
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
    fetchCount: null,
    categoryId: null,
    categoryName: null,
    categoryPosition: null,
    gameName: null,
    isMustHave: false,
    isAgentFile: false,
    lanUrl: null,
    lanStatus: null,
  },
]

const agentStatus: AgentStatusPayload = {
  online: true,
  roles: ['poll', 'downloads'],
  publicUrl: 'http://192.168.0.5:8080',
  freeBytes: 5_368_709_120,
  looseFiles: [{ name: 'patch.zip', size: 2048 }],
  refused: [2],
}

// Shows whether the page opened the dialog and lets a test emit its events
const DialogDownloads = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object as PropType<ListDownloadsEntry>, default: undefined },
    agentFile: {
      type: Object as PropType<AgentStatusPayload['looseFiles'][number]>,
      default: undefined,
    },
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
        ? h(
            'div',
            {
              'data-testid': 'dialog-downloads',
              'data-edit-name': props.data?.name,
              'data-agent-file': props.agentFile?.name,
            },
            [
              h('button', { onClick: save }, 'dialog save'),
              h('button', { onClick: edit }, 'dialog edit'),
            ],
          )
        : null
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToEdit?: boolean
  isAllowedToDelete?: boolean
}

const mockDownloads = (permissions: Permissions = {}) => {
  const $downloads = {
    apiList: vi.fn().mockResolvedValue(downloads),
    apiMustHaves: vi.fn().mockResolvedValue([]),
    apiAgentStatus: vi.fn().mockResolvedValue(null),
    apiCreate: vi.fn(),
    apiEdit: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({}),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToEdit: computed(() => permissions.isAllowedToEdit ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
  }
  vi.mocked(useDownloads).mockReturnValue($downloads)
  return $downloads
}

const mockCategories = (isAllowedToEdit = false) => {
  const $categories = {
    apiList: vi.fn().mockResolvedValue([]),
    apiCreate: vi.fn(),
    apiEdit: vi.fn(),
    apiRemove: vi.fn(),
    apiOrder: vi.fn(),
    isAllowedToEdit: computed(() => isAllowedToEdit),
  }
  vi.mocked(useDownloadCategories).mockReturnValue($categories)
  return $categories
}

const mockListWith = (overrides: Partial<ListDownloadsEntry>) => {
  const $downloads = mockDownloads()
  $downloads.apiList.mockResolvedValue([
    {
      ...downloads[1],
      filePath: '',
      filename: null,
      ...overrides,
    },
  ])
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
  beforeEach(() => {
    copy.mockReset()
    mockCategories()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should set the page title', async () => {
    mockDownloads()

    await renderPage()

    expect(pageTitle()).toBe('menu.general.downloads')
  })

  it('should link an upload through the file route', async () => {
    mockDownloads()

    await renderPage()

    const link = within(getDownloadWidget('Voice Client')).getByTestId(
      'download-link',
    )
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/downloads/2/file',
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
      'http://localhost:3000/api/general/downloads/1/file',
    )
    expect(link).toHaveAttribute('download', 'maps.zip')
    expect(link).toHaveAccessibleName(
      'pages.downloads.downloadName {"name":"Map Pack"}',
    )
    expect(within(link).getByTestId('preview-image')).toBeInTheDocument()
  })

  it('should show the count to an editor', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      { ...downloads[0], fetchCount: 123 },
      { ...downloads[1], fetchCount: 0 },
    ])

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('download-fetch-count'),
    ).toHaveTextContent('pages.downloads.fetchCount {"count":123}')
    expect(
      within(getDownloadWidget('Voice Client')).getByTestId(
        'download-fetch-count',
      ),
    ).toHaveTextContent('pages.downloads.fetchCount {"count":0}')
  })

  it('should show no count to an attendee', async () => {
    mockDownloads()

    await renderPage()

    expect(screen.queryByTestId('download-fetch-count')).not.toBeInTheDocument()
  })

  it('should show the size read from the disk on the button of a file', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('download-link'),
    ).toHaveTextContent('pages.downloads.downloadWithSize {"size":"11,8 MiB"}')
  })

  it('should show no size for a file that is missing on the disk', async () => {
    mockListWith({
      filePath: '/files/gone.zip',
      filename: 'gone.zip',
      size: 1024,
      fileSize: null,
    })

    await renderPage()

    expect(screen.getByTestId('download-link')).toHaveTextContent(
      /^pages\.downloads\.download$/,
    )
  })

  it('should show the typed size on the button of a link', async () => {
    mockListWith({
      url: 'https://example.com/map.zip',
      size: 5 * 1024 * 1024,
      fileSize: null,
    })

    await renderPage()

    expect(screen.getByTestId('download-link')).toHaveTextContent(
      'pages.downloads.openLink {"size":"5 MiB"}',
    )
  })

  it('should open a link without a size without one on the button', async () => {
    mockListWith({ url: 'https://example.com/map.zip', size: null })

    await renderPage()

    expect(screen.getByTestId('download-link')).toHaveTextContent(
      /^pages\.downloads\.openLinkNoSize$/,
    )
  })

  it('should show a copy button for the checksum when there is one', async () => {
    mockDownloads()

    await renderPage()

    expect(
      within(getDownloadWidget('Map Pack')).getByTestId('download-checksum'),
    ).toHaveTextContent('a'.repeat(64))
    await userEvent.click(
      within(getDownloadWidget('Map Pack')).getByTestId('checksum-copy'),
    )
    expect(copy).toHaveBeenCalledWith('a'.repeat(64))
    expect(
      within(getDownloadWidget('Voice Client')).queryByTestId(
        'download-checksum',
      ),
    ).not.toBeInTheDocument()
  })

  it('should render an http link as an external link', async () => {
    mockListWith({ url: 'https://example.com/map.zip' })

    await renderPage()

    const link = screen.getByTestId('download-link')
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/downloads/2/go',
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener')
    expect(link).not.toHaveAttribute('download')
  })

  it('should open a steam link in the same tab, as the Steam client takes it', async () => {
    mockListWith({ url: 'steam://install/730' })

    await renderPage()

    for (const link of [
      screen.getByTestId('download-link'),
      screen.getByTestId('download-image-link'),
    ]) {
      expect(link).toHaveAttribute(
        'href',
        'http://localhost:3000/api/general/downloads/2/go',
      )
      expect(link).not.toHaveAttribute('target')
      expect(link).not.toHaveAttribute('rel')
    }
  })

  it('should link the preview image of a link download to its url', async () => {
    mockListWith({ url: 'steam://install/730' })

    await renderPage()

    const link = screen.getByTestId('download-image-link')
    expect(link).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/downloads/2/go',
    )
    expect(link).toHaveAccessibleName(
      'pages.downloads.openName {"name":"Voice Client"}',
    )
  })

  it.each([
    '\\\\server\\share\\maps',
    'smb://server/share',
    'ftp://server/maps.zip',
  ])(
    'should offer copy and show the path instead of a link for %s',
    async (url) => {
      mockListWith({ url })

      await renderPage()

      expect(screen.queryByTestId('download-link')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('download-image-link'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('download-path')).toHaveTextContent(url)
      await userEvent.click(screen.getByTestId('download-copy'))
      expect(copy).toHaveBeenCalledWith(url)
    },
  )

  it.each([
    ['\\\\server\\share\\maps', 'pages.downloads.copyPath'],
    ['smb://server/share', 'pages.downloads.copyLink'],
  ])('should name the copy button of %s %s', async (url, text) => {
    mockListWith({ url })

    await renderPage()

    expect(screen.getByTestId('download-copy')).toHaveTextContent(text)
  })

  it('should never render a javascript url as a link', async () => {
    mockListWith({ url: 'javascript:alert(1)' })

    await renderPage()

    expect(document.querySelector('a[href^="javascript"]')).toBeNull()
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

  it('should say so instead of the hint when the downloads could not be loaded', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(
      screen.queryByText('pages.downloads.noDownloads'),
    ).not.toBeInTheDocument()
  })

  it('should load the downloads again on a retry', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue(null)
    await renderPage()
    $downloads.apiList.mockResolvedValue(downloads)

    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect($downloads.apiList).toHaveBeenCalledTimes(2)
    expect(getDownloadWidget('Map Pack')).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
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

  it('should keep the downloads when a reload fails', async () => {
    const $downloads = mockDownloads()
    await renderPage()
    $downloads.apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.DOWNLOADS)
    await flushPromises()

    expect(screen.getByText('Map Pack')).toBeInTheDocument()
    expect(
      screen.queryByText('pages.downloads.noDownloads'),
    ).not.toBeInTheDocument()
  })

  it('should not show any actions without permissions', async () => {
    mockDownloads()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
  })

  it('should open the dialog with the download to edit', async () => {
    mockDownloads({ isAllowedToEdit: true })
    await renderPage()

    await userEvent.click(
      within(getDownloadWidget('Voice Client')).getByTestId('button-edit'),
    )

    expect(screen.getByTestId('dialog-downloads')).toHaveAttribute(
      'data-edit-name',
      'Voice Client',
    )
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

describe('downloads page with the LAN agent', () => {
  const withLan = (
    lan: Pick<ListDownloadsEntry, 'lanUrl' | 'lanStatus'>,
    permissions: Permissions = {},
  ) => {
    const $downloads = mockDownloads(permissions)
    $downloads.apiList.mockResolvedValue([{ ...downloads[0], ...lan }])
    return $downloads
  }

  it('should show the LAN badge and link the LAN copy in a new tab', async () => {
    withLan({
      lanUrl: 'http://10.0.0.5:8080/files/1/maps.zip',
      lanStatus: { status: 'ready', percent: 100 },
    })

    await renderPage()

    const widget = getDownloadWidget('Map Pack')
    expect(within(widget).getByTestId('download-lan-status')).toHaveTextContent(
      'pages.downloads.lan.ready',
    )
    const button = within(widget).getByTestId('download-link')
    expect(button).toHaveAttribute(
      'href',
      'http://10.0.0.5:8080/files/1/maps.zip',
    )
    expect(button).toHaveAttribute('target', '_blank')
    expect(within(widget).getByTestId('download-image-link')).toHaveAttribute(
      'href',
      'http://10.0.0.5:8080/files/1/maps.zip',
    )
  })

  it('should show a disabled button for an agent file while the agent is offline', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      {
        ...downloads[0],
        filePath: null,
        filename: null,
        fileSize: null,
        isAgentFile: true,
        lanUrl: null,
        lanStatus: null,
      },
    ])

    await renderPage()

    const widget = getDownloadWidget('Map Pack')
    expect(
      within(widget).queryByTestId('download-link'),
    ).not.toBeInTheDocument()
    expect(
      within(widget).queryByTestId('download-image-link'),
    ).not.toBeInTheDocument()
    expect(within(widget).getByTestId('download-unavailable')).toBeDisabled()
  })

  it('should link the backend while there is no LAN copy', async () => {
    withLan({ lanUrl: null, lanStatus: null })

    await renderPage()

    expect(screen.getByTestId('download-link')).toHaveAttribute(
      'href',
      'http://localhost:3000/api/general/downloads/1/file',
    )
    expect(screen.queryByTestId('download-lan-status')).not.toBeInTheDocument()
  })

  it('should show the percent of a fetching download', async () => {
    withLan({ lanUrl: null, lanStatus: { status: 'fetching', percent: 43.2 } })

    await renderPage()

    expect(screen.getByTestId('download-lan-status')).toHaveTextContent(
      'pages.downloads.lan.fetching {"percent":43}',
    )
  })

  it('should show no-space', async () => {
    withLan({ lanUrl: null, lanStatus: { status: 'noSpace', percent: null } })

    await renderPage()

    expect(screen.getByTestId('download-lan-status')).toHaveTextContent(
      'pages.downloads.lan.noSpace',
    )
  })

  it('should show a failed fetch to an editor only', async () => {
    const failed = { status: 'failed', percent: null } as const
    withLan({ lanUrl: null, lanStatus: failed })
    const view = await renderPage()
    expect(screen.queryByTestId('download-lan-status')).not.toBeInTheDocument()
    view.unmount()

    withLan({ lanUrl: null, lanStatus: failed }, { isAllowedToEdit: true })
    await renderPage()

    expect(screen.getByTestId('download-lan-status')).toHaveTextContent(
      'pages.downloads.lan.failed',
    )
  })

  it('should list the loose files for an editor and publish one', async () => {
    const $downloads = mockDownloads({
      isAllowedToEdit: true,
      isAllowedToAdd: true,
    })
    $downloads.apiAgentStatus.mockResolvedValue(agentStatus)
    await renderPage()

    expect(screen.getByTestId('agent-online')).toHaveTextContent(
      'pages.downloads.agent.online',
    )
    expect(screen.getByTestId('agent-free')).toHaveTextContent(
      'pages.downloads.agent.freeSpace',
    )
    expect(screen.getByTestId('agent-refused')).toHaveTextContent(
      'Voice Client',
    )
    expect(screen.getByTestId('agent-loose-file')).toHaveTextContent(
      'patch.zip',
    )

    await userEvent.click(screen.getByTestId('agent-publish'))

    expect(screen.getByTestId('dialog-downloads')).toHaveAttribute(
      'data-agent-file',
      'patch.zip',
    )
  })

  it('should show the reported roles and address on the agent card', async () => {
    const $downloads = mockDownloads({ isAllowedToEdit: true })
    $downloads.apiAgentStatus.mockResolvedValue(agentStatus)

    await renderPage()

    expect(screen.getByTestId('agent-roles')).toHaveTextContent(
      'pages.downloads.agent.roles',
    )
    expect(screen.getByTestId('agent-address')).toHaveTextContent(
      'pages.downloads.agent.address',
    )
  })

  it('should show unknown roles for an online agent without a report', async () => {
    const $downloads = mockDownloads({ isAllowedToEdit: true })
    $downloads.apiAgentStatus.mockResolvedValue({
      ...agentStatus,
      roles: [],
      publicUrl: null,
      freeBytes: null,
      looseFiles: [],
      refused: [],
    })

    await renderPage()

    expect(screen.getByTestId('agent-roles')).toHaveTextContent(
      'pages.downloads.agent.rolesUnknown',
    )
    expect(screen.queryByTestId('agent-address')).not.toBeInTheDocument()
  })

  it('should show an offline agent with its last known roles', async () => {
    const $downloads = mockDownloads({ isAllowedToEdit: true })
    $downloads.apiAgentStatus.mockResolvedValue({
      ...agentStatus,
      online: false,
    })

    await renderPage()

    expect(screen.getByTestId('agent-online')).toHaveTextContent(
      'pages.downloads.agent.offline',
    )
  })

  it('should hide the agent card from attendees', async () => {
    const $downloads = mockDownloads()
    $downloads.apiAgentStatus.mockResolvedValue(agentStatus)

    await renderPage()

    expect($downloads.apiAgentStatus).not.toHaveBeenCalled()
    expect(screen.queryByTestId('agent-card')).not.toBeInTheDocument()
  })

  it('should hide the agent card without a downloads agent', async () => {
    const $downloads = mockDownloads({ isAllowedToEdit: true })
    $downloads.apiAgentStatus.mockResolvedValue({
      ...agentStatus,
      roles: ['poll'],
    })

    await renderPage()

    expect(screen.queryByTestId('agent-card')).not.toBeInTheDocument()
  })
})

describe('downloads page highlight', () => {
  it('should mark the download of the highlight query', async () => {
    mockDownloads()
    useRoute().query.highlight = '2'

    await renderPage()
    await flushPromises()

    const widget = getDownloadWidget('Voice Client')
    expect(widget).toHaveAttribute('data-highlight-id', '2')
    expect(widget).toHaveClass('is-highlighted')
    expect(getDownloadWidget('Map Pack')).not.toHaveClass('is-highlighted')
  })
})

const download = (
  id: number,
  overrides: Partial<ListDownloadsEntry>,
): ListDownloadsEntry => ({
  ...downloads[1],
  id,
  name: `Download ${id}`,
  filename: null,
  filePath: '',
  ...overrides,
})

const sectionTitles = () =>
  screen
    .queryAllByTestId('download-section-title')
    .map((title) => title.textContent.trim())

describe('downloads page sections', () => {
  beforeEach(() => {
    mockCategories()
  })

  it('should group by category in their order', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {
        categoryId: 7,
        categoryName: 'Tools',
        categoryPosition: 1,
      }),
      download(2, {
        categoryId: 3,
        categoryName: 'Games',
        categoryPosition: 0,
      }),
      download(3, {
        categoryId: 7,
        categoryName: 'Tools',
        categoryPosition: 1,
      }),
    ])

    await renderPage()

    expect(sectionTitles()).toEqual(['Games', 'Tools'])
    const sections = screen.getAllByTestId('download-section')
    expect(within(sections[0]).getByText('Download 2')).toBeInTheDocument()
    expect(within(sections[1]).getByText('Download 1')).toBeInTheDocument()
    expect(within(sections[1]).getByText('Download 3')).toBeInTheDocument()
  })

  it('should put downloads without a category under their own last section', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {}),
      download(2, {
        categoryId: 4,
        categoryName: 'Other',
        categoryPosition: 5,
      }),
      download(3, {
        categoryId: 3,
        categoryName: 'Games',
        categoryPosition: 1,
      }),
    ])

    await renderPage()

    // The category named Other is an ordinary section, the fallback is the translated label and last.
    expect(sectionTitles()).toEqual([
      'Games',
      'Other',
      'pages.downloads.categories.uncategorized',
    ])
    const sections = screen.getAllByTestId('download-section')
    expect(within(sections[2]).getByText('Download 1')).toBeInTheDocument()
    expect(within(sections[1]).getByText('Download 2')).toBeInTheDocument()
  })

  it('should sort must-haves first with a badge', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, { name: 'Alpha' }),
      download(2, { name: 'Zeta', isMustHave: true }),
    ])

    await renderPage()

    const ids = [...document.querySelectorAll('[data-highlight-id]')].map(
      (card) => card.getAttribute('data-highlight-id'),
    )
    expect(ids).toEqual(['2', '1'])
    expect(
      within(getDownloadWidget('Zeta')).getByTestId('download-must-have'),
    ).toBeInTheDocument()
    expect(
      within(getDownloadWidget('Alpha')).queryByTestId('download-must-have'),
    ).not.toBeInTheDocument()
  })

  it('should show the game of a download as a chip', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([download(1, { gameName: 'Quake' })])

    await renderPage()

    expect(screen.getByTestId('download-game')).toHaveTextContent('Quake')
  })

  it('should hide an empty category', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {
        categoryId: 3,
        categoryName: 'Games',
        categoryPosition: 0,
      }),
    ])

    await renderPage()

    // Neither a section without downloads nor Other without any.
    expect(sectionTitles()).toEqual(['Games'])
  })

  it('should filter with the search and hide the sections it empties', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {
        name: 'Quake patch',
        categoryId: 3,
        categoryName: 'Games',
        categoryPosition: 0,
      }),
      download(2, {
        name: 'Voice',
        categoryId: 4,
        categoryName: 'Tools',
        categoryPosition: 1,
      }),
    ])

    await renderPage()
    await userEvent.type(
      screen.getByLabelText('pages.downloads.search'),
      'QUAKE',
    )

    expect(screen.getByText('Quake patch')).toBeInTheDocument()
    expect(screen.queryByText('Voice')).not.toBeInTheDocument()
    expect(sectionTitles()).toEqual(['Games'])
  })

  it('should bring every section back when the clear button empties the search', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {
        name: 'Quake patch',
        categoryId: 3,
        categoryName: 'Games',
        categoryPosition: 0,
      }),
      download(2, {
        name: 'Voice',
        categoryId: 4,
        categoryName: 'Tools',
        categoryPosition: 1,
      }),
    ])

    await renderPage()
    await userEvent.type(
      screen.getByLabelText('pages.downloads.search'),
      'quake',
    )
    expect(sectionTitles()).toEqual(['Games'])
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear pages.downloads.search' }),
    )

    expect(screen.getByLabelText('pages.downloads.search')).toHaveValue('')
    expect(sectionTitles()).toEqual(['Games', 'Tools'])
  })

  it('should break a tie of the category position by the id', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, {
        categoryId: 9,
        categoryName: 'Nine',
        categoryPosition: 2,
      }),
      download(2, {
        categoryId: 5,
        categoryName: 'Five',
        categoryPosition: 2,
      }),
    ])

    await renderPage()

    expect(sectionTitles()).toEqual(['Five', 'Nine'])
  })

  it('should say so when the search finds nothing', async () => {
    mockDownloads()

    await renderPage()
    await userEvent.type(screen.getByLabelText('pages.downloads.search'), 'zzz')

    expect(screen.getByTestId('downloads-no-match')).toBeInTheDocument()
  })

  it('should pre-fill the search from ?game', async () => {
    const $downloads = mockDownloads()
    $downloads.apiList.mockResolvedValue([
      download(1, { name: 'Quake patch', gameName: 'Quake' }),
      download(2, { name: 'Voice' }),
    ])
    useRoute().query.game = 'Quake'

    await renderPage()

    expect(screen.getByLabelText('pages.downloads.search')).toHaveValue('Quake')
    expect(screen.getByText('Quake patch')).toBeInTheDocument()
    expect(screen.queryByText('Voice')).not.toBeInTheDocument()
  })

  it('should hide the category editor from attendees', async () => {
    mockDownloads({ isAllowedToAdd: true })
    const $categories = mockCategories(false)

    await renderPage()

    expect(
      screen.queryByTestId('download-categories-open'),
    ).not.toBeInTheDocument()
    expect($categories.apiList).not.toHaveBeenCalled()
  })

  it('should show the category editor to an editor and load the categories', async () => {
    mockDownloads({ isAllowedToEdit: true })
    const $categories = mockCategories(true)

    await renderPage()

    expect(screen.getByTestId('download-categories-open')).toBeInTheDocument()
    expect($categories.apiList).toHaveBeenCalled()
  })
})
