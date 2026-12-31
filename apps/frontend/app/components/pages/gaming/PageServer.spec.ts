// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { flushPromises } from '@vue/test-utils'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import translateWithParams from '~~/tests/utils/translateWithParams'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import pollInterval from '~/utils/pollInterval'
import PageServer from './PageServer.vue'

vi.mock('~/composables/pages/gaming/useGameServers', () => ({
  default: vi.fn(),
}))

const createServer = (
  server: Partial<Omit<ListGameServerEntry, 'info'>> &
    Pick<ListGameServerEntry, 'id'> & {
      info?: Partial<ListGameServerEntry['info']>
    },
): ListGameServerEntry => {
  return {
    gamedigId: 'counterstrike2',
    ip: '10.0.0.1',
    port: '27015',
    customServer: false,
    gameName: 'Counter-Strike 2',
    ...server,
    info: {
      online: true,
      map: 'de_dust2',
      maxPlayers: 10,
      serverName: 'LAN CS',
      socketAddress: '10.0.0.1:27015',
      players: [{ name: 'Alice' }, { name: 'Bob' }],
      bots: [],
      agentOffline: false,
      ...server.info,
    },
  }
}

const servers = [
  createServer({ id: 1 }),
  createServer({
    id: 2,
    gamedigId: 'minecraft',
    ip: '10.0.0.2',
    port: '25565',
    gameName: 'Minecraft',
    info: {
      online: null,
      map: null,
      maxPlayers: null,
      serverName: null,
      socketAddress: '10.0.0.2:25565',
      players: [],
      bots: [],
      agentOffline: false,
    },
  }),
  createServer({
    id: 3,
    ip: '10.0.0.3',
    port: '7777',
    customServer: true,
    gameName: 'Terraria',
    info: {
      online: null,
      map: null,
      maxPlayers: null,
      serverName: null,
      socketAddress: '10.0.0.3:7777',
      players: [],
      bots: [],
      agentOffline: false,
    },
  }),
]

// Shows which server the page handed to the dialog and lets a test emit its events
const DialogServer = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    data: { type: Object, default: undefined },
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
        ? h('div', { 'data-testid': 'dialog-server' }, [
            props.data ? `edit ${props.data.gameName}` : 'add',
            h('button', { onClick: save }, 'dialog save'),
            h('button', { onClick: edit }, 'dialog edit'),
          ])
        : null
  },
})

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToUpdate?: boolean
  isAllowedToDelete?: boolean
}

const mockGameServers = (permissions: Permissions = {}) => {
  const $gameServers = {
    apiList: vi.fn().mockResolvedValue(servers),
    apiHistory: vi.fn().mockResolvedValue({ events: [], onlineBefore: null }),
    apiCreate: vi.fn(),
    apiEdit: vi.fn(),
    apiDelete: vi.fn().mockResolvedValue({}),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToUpdate: computed(() => permissions.isAllowedToUpdate ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
    validateIpAddress: vi.fn(),
    validatePort: vi.fn(),
    getValidationRules: vi.fn(),
  }
  vi.mocked(useGameServers).mockReturnValue($gameServers)
  return $gameServers
}

const renderPage = (props: InstanceType<typeof PageServer>['$props'] = {}) => {
  return renderAsyncComponent(PageServer, {
    props,
    global: {
      stubs: { DialogServer },
    },
  })
}

const getServerWidget = (gameName: string) => {
  return screen.getByText(gameName).closest<HTMLElement>('.widget')!
}

describe('PageServer', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the agent hint once above the list', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue(
      [1, 2].map((id) =>
        createServer({
          id,
          info: {
            online: null,
            map: null,
            maxPlayers: null,
            serverName: null,
            socketAddress: `10.0.0.${id}:27015`,
            players: [],
            bots: [],
            agentOffline: true,
          },
        }),
      ),
    )

    await renderPage()

    expect(
      screen.getAllByText('pages.gaming.server.agentOffline'),
    ).toHaveLength(1)
  })

  it('should not show the agent hint while the agent reports', async () => {
    mockGameServers()

    await renderPage()

    expect(
      screen.queryByText('pages.gaming.server.agentOffline'),
    ).not.toBeInTheDocument()
  })

  it('should render the info of a polled server', async () => {
    mockGameServers()

    await renderPage()

    const widget = getServerWidget('Counter-Strike 2')
    expect(within(widget).getByTestId('server-address')).toHaveTextContent(
      '10.0.0.1:27015',
    )
    expect(widget).toHaveTextContent(
      'pages.gaming.server.info.serverName: LAN CS',
    )
    expect(widget).toHaveTextContent('pages.gaming.server.info.players: 2/10')
    expect(widget).toHaveTextContent('pages.gaming.server.info.map: de_dust2')
  })

  it('should name the players of a polled server', async () => {
    mockGameServers()

    await renderPage()

    const players = within(getServerWidget('Counter-Strike 2')).getByTestId(
      'server-players',
    )
    expect(players).toHaveTextContent('Alice')
    expect(players).toHaveTextContent('Bob')
  })

  it('should mark a polled server as online in the header', async () => {
    mockGameServers()

    await renderPage()

    const widget = getServerWidget('Counter-Strike 2')
    expect(within(widget).getByTestId('server-status')).toHaveClass(
      'bg-success',
    )
    expect(within(widget).getByTestId('server-state')).toHaveTextContent(
      'pages.gaming.server.info.online',
    )
    expect(widget).not.toHaveClass('server--offline')
  })

  it('should mark a server that was not polled yet as unknown, not as offline, and only show its address', async () => {
    mockGameServers()

    await renderPage()

    const widget = getServerWidget('Minecraft')
    expect(within(widget).getByTestId('server-status')).toHaveClass(
      'bg-grey-lighten-1',
    )
    expect(within(widget).getByTestId('server-state')).toHaveTextContent(
      'pages.gaming.server.info.unknown',
    )
    expect(widget).not.toHaveClass('server--offline')
    expect(within(widget).getByTestId('server-address')).toHaveTextContent(
      '10.0.0.2:25565',
    )
    expect(widget).toHaveTextContent('pages.gaming.server.info.unknownHint')
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.serverName')
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.players')
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.map')
  })

  it('should render a server that did not answer the last poll as offline', async () => {
    const $gameServers = mockGameServers()
    // what the poll stores when the server does not answer
    $gameServers.apiList.mockResolvedValue([
      createServer({
        id: 4,
        gameName: 'Quake 3',
        info: {
          online: false,
          map: '',
          maxPlayers: 0,
          serverName: '',
          socketAddress: '10.0.0.4:27960',
          players: [],
          bots: [],
          agentOffline: false,
        },
      }),
    ])

    await renderPage()

    const widget = getServerWidget('Quake 3')
    expect(within(widget).getByTestId('server-status')).toHaveClass('bg-error')
    expect(within(widget).getByTestId('server-state')).toHaveTextContent(
      'pages.gaming.server.info.offline',
    )
    expect(widget).toHaveClass('server--offline')
    expect(widget).toHaveTextContent('pages.gaming.server.info.offlineHint')
  })

  it('should render a server that answers without a name as online', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue([
      createServer({ id: 4, info: { serverName: '' } }),
    ])

    await renderPage()

    const widget = getServerWidget('Counter-Strike 2')
    expect(widget).not.toHaveClass('server--offline')
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.serverName')
    expect(widget).toHaveTextContent('pages.gaming.server.info.players: 2/10')
  })

  it('should only render the address of a custom server', async () => {
    mockGameServers()

    await renderPage()

    const widget = getServerWidget('Terraria')
    expect(within(widget).getByTestId('server-address')).toHaveTextContent(
      '10.0.0.3:7777',
    )
    expect(widget).toHaveTextContent(
      'pages.gaming.server.info.noFurtherInformation',
    )
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.serverName')
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.players')
  })

  it('should neither show a status nor grey out a custom server, as it is not polled', async () => {
    mockGameServers()

    await renderPage()

    const widget = getServerWidget('Terraria')
    expect(
      within(widget).queryByTestId('server-status'),
    ).not.toBeInTheDocument()
    expect(widget).not.toHaveClass('server--offline')
  })

  it('should only render the first servers when maxEntries is set', async () => {
    mockGameServers()

    await renderPage({ maxEntries: 1 })

    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
    expect(screen.queryByText('Terraria')).not.toBeInTheDocument()
  })

  it('should render a hint when there are no servers', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue([])

    await renderPage()

    expect(
      screen.getByText('pages.gaming.server.noServers'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('should offer a retry in place of the hint when the first load failed', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue(null)
    await renderPage()

    expect(
      screen.queryByText('pages.gaming.server.noServers'),
    ).not.toBeInTheDocument()
    $gameServers.apiList.mockResolvedValue(servers)
    await userEvent.click(
      within(screen.getByTestId('load-failed')).getByRole('button'),
    )
    await flushPromises()

    expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
  })

  it('should say that the poll agent is missing, not that a check comes, while it does not report', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue([
      createServer({
        id: 1,
        info: {
          online: null,
          map: null,
          maxPlayers: null,
          serverName: null,
          socketAddress: '10.0.0.1:27015',
          players: [],
          bots: [],
          agentOffline: true,
        },
      }),
    ])

    await renderPage()

    const widget = getServerWidget('Counter-Strike 2')
    expect(widget).toHaveTextContent(
      'pages.gaming.server.info.agentUnknownHint',
    )
    expect(widget).not.toHaveTextContent('pages.gaming.server.info.unknownHint')
  })

  it('should name the first eight players of a full server and count the rest', async () => {
    const $gameServers = mockGameServers()
    $gameServers.apiList.mockResolvedValue([
      createServer({
        id: 1,
        info: {
          players: Array.from({ length: 12 }, (_, index) => ({
            name: `Player ${index + 1}`,
          })),
        },
      }),
    ])

    await renderPage()

    const players = within(getServerWidget('Counter-Strike 2')).getByTestId(
      'server-players',
    )
    expect(players).toHaveTextContent('Player 8')
    expect(players).not.toHaveTextContent('Player 9')
    expect(
      within(players).getByTestId('server-players-more'),
    ).toHaveTextContent('pages.gaming.server.info.morePlayers')
  })

  it('should not render the hint while servers exist', async () => {
    mockGameServers()

    await renderPage()

    expect(
      screen.queryByText('pages.gaming.server.noServers'),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['a visitor', {}, {}, false],
    ['someone allowed to add', { isAllowedToAdd: true }, {}, true],
    [
      'someone allowed to add in the preview',
      { isAllowedToAdd: true },
      { isPreview: true },
      false,
    ],
  ] as const)(
    'should tell only those who can add a server how to add one, here %s',
    async (_, permissions, props, isShown) => {
      const $gameServers = mockGameServers(permissions)
      $gameServers.apiList.mockResolvedValue([])

      await renderPage(props)

      expect(Boolean(screen.queryByTestId('server-add-hint'))).toBe(isShown)
    },
  )

  it('should reload the servers every poll interval while the live updates are down', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $gameServers = mockGameServers()
    await renderPage()
    $gameServers.apiList.mockResolvedValue([
      createServer({ id: 4, gameName: 'Factorio' }),
    ])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect($gameServers.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Factorio')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should reload the servers on a live update', async () => {
    const $gameServers = mockGameServers()
    await renderPage()
    $gameServers.apiList.mockResolvedValue([
      createServer({ id: 4, gameName: 'Factorio' }),
    ])

    publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
    await flushPromises()

    expect($gameServers.apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Factorio')).toBeInTheDocument()
    expect(screen.queryByText('Minecraft')).not.toBeInTheDocument()
  })

  it('should keep the servers when a reload fails', async () => {
    const $gameServers = mockGameServers()
    await renderPage()
    $gameServers.apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
    await flushPromises()

    expect(screen.getByText('Counter-Strike 2')).toBeInTheDocument()
  })

  it('should stop reloading once unmounted', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const $gameServers = mockGameServers()
    const view = await renderPage()

    view.unmount()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect($gameServers.apiList).toHaveBeenCalledTimes(1)
  })

  it('should not show any actions without permissions', async () => {
    mockGameServers()

    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    ['isAllowedToAdd', 'dialog-open-add', 1],
    ['isAllowedToUpdate', 'button-edit', 3],
    ['isAllowedToDelete', 'button-delete', 3],
  ] as const)(
    'should show the actions allowed by %s',
    async (permission, testId, amount) => {
      mockGameServers({ [permission]: true })

      await renderPage()

      expect(screen.getAllByTestId(testId)).toHaveLength(amount)
    },
  )

  it('should show no add, edit or delete buttons in the preview', async () => {
    mockGameServers({
      isAllowedToAdd: true,
      isAllowedToUpdate: true,
      isAllowedToDelete: true,
    })

    await renderPage({ isPreview: true })

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it('should open an empty dialog to add a server', async () => {
    mockGameServers({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-server')).toHaveTextContent('add')
  })

  it('should open the dialog with the server to edit', async () => {
    mockGameServers({ isAllowedToUpdate: true })
    await renderPage()

    await userEvent.click(
      within(getServerWidget('Minecraft')).getByTestId('button-edit'),
    )

    expect(screen.getByTestId('dialog-server')).toHaveTextContent(
      'edit Minecraft',
    )
  })

  it('should not render the dialog without permission to add or edit', async () => {
    mockGameServers({ isAllowedToDelete: true })

    await renderPage()

    expect(screen.queryByTestId('dialog-server')).not.toBeInTheDocument()
  })

  it('should not render the dialog in the preview', async () => {
    mockGameServers({ isAllowedToAdd: true, isAllowedToUpdate: true })

    await renderPage({ isPreview: true })

    expect(screen.queryByTestId('dialog-server')).not.toBeInTheDocument()
  })

  it.each(['dialog save', 'dialog edit'])(
    'should reload the servers after the %s',
    async (button) => {
      const $gameServers = mockGameServers({ isAllowedToAdd: true })
      await renderPage()
      await userEvent.click(screen.getByTestId('dialog-open-add'))

      await userEvent.click(screen.getByRole('button', { name: button }))

      expect($gameServers.apiList).toHaveBeenCalledTimes(2)
    },
  )

  it('should name the game and address of the server in the delete confirmation', async () => {
    mockGameServers({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getServerWidget('Minecraft')).getByTestId('button-delete'),
    )

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Minecraft (10.0.0.2:25565)',
    })
  })

  it('should delete a server after confirming and reload the servers', async () => {
    const $gameServers = mockGameServers({ isAllowedToDelete: true })
    await renderPage()

    await userEvent.click(
      within(getServerWidget('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($gameServers.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($gameServers.apiList).toHaveBeenCalledTimes(2)
  })

  it('should not reload the servers when deleting fails', async () => {
    const $gameServers = mockGameServers({ isAllowedToDelete: true })
    $gameServers.apiDelete.mockResolvedValue(null)
    await renderPage()

    await userEvent.click(
      within(getServerWidget('Minecraft')).getByTestId('button-delete'),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($gameServers.apiDelete).toHaveBeenCalledExactlyOnceWith(2)
    expect($gameServers.apiList).toHaveBeenCalledTimes(1)
  })

  describe('status strip', () => {
    const hoursAgo = (hours: number) =>
      new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()

    const segmentsOf = (gameName: string) =>
      within(getServerWidget(gameName))
        .getAllByTestId('server-history-segment')
        .map((segment) => segment.className)

    it('should draw the strip with a red part for the outage', async () => {
      const $gameServers = mockGameServers()
      $gameServers.apiHistory.mockResolvedValue({
        events: [
          { online: false, at: hoursAgo(6) },
          { online: true, at: hoursAgo(3) },
        ],
        onlineBefore: true,
      })

      await renderPage()
      await flushPromises()

      const classes = segmentsOf('Counter-Strike 2')
      expect(classes).toHaveLength(3)
      expect(classes[0]).toContain('bg-success')
      expect(classes[1]).toContain('bg-error')
      expect(classes[2]).toContain('bg-success')
      expect($gameServers.apiHistory).toHaveBeenCalledWith(1, 24)
    })

    it('should tell a screen reader how much of the day the server was online', async () => {
      // 87.5 % sits on the rounding boundary: once the page loads a few milliseconds after hoursAgo, the summed
      // segments can land just below it and round to 87, so the clock stands still
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.mocked(useI18n().t).mockImplementation(
        (key: string | number, params?: Record<string, unknown>) =>
          translateWithParams(String(key), params),
      )
      const $gameServers = mockGameServers()
      $gameServers.apiHistory.mockResolvedValue({
        events: [
          { online: false, at: hoursAgo(6) },
          { online: true, at: hoursAgo(3) },
        ],
        onlineBefore: true,
      })

      await renderPage()
      await flushPromises()

      expect(
        within(getServerWidget('Counter-Strike 2')).getByRole('img', {
          name: 'pages.gaming.server.history.label {"percent":88}',
        }),
      ).toBeInTheDocument()
    })

    it('should start the strip at the first event when the state before is unknown', async () => {
      const $gameServers = mockGameServers()
      $gameServers.apiHistory.mockResolvedValue({
        events: [{ online: true, at: hoursAgo(2) }],
        onlineBefore: null,
      })

      await renderPage()
      await flushPromises()

      const classes = segmentsOf('Counter-Strike 2')
      expect(classes[0]).toContain('bg-grey')
      expect(classes[1]).toContain('bg-success')
    })

    it('should describe the strip for a screen reader and skip custom servers', async () => {
      mockGameServers()

      await renderPage()
      await flushPromises()

      expect(
        within(getServerWidget('Counter-Strike 2')).getByRole('img', {
          name: 'pages.gaming.server.history.label',
        }),
      ).toBeInTheDocument()
      expect(
        within(getServerWidget('Terraria')).queryByTestId('server-history'),
      ).not.toBeInTheDocument()
    })

    // server 1 with the answer of the last poll changed
    const offlineServers = () => [
      createServer({ id: 1, info: { online: false } }),
      servers[1],
      servers[2],
    ]

    it('should not load the strips again on an update that changes no state', async () => {
      const $gameServers = mockGameServers()
      await renderPage()
      await flushPromises()
      expect($gameServers.apiHistory).toHaveBeenCalledTimes(2)

      $gameServers.apiList.mockResolvedValue([
        createServer({ id: 1, info: { players: [] } }),
        servers[1],
        servers[2],
      ])
      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
      await flushPromises()

      expect($gameServers.apiList).toHaveBeenCalledTimes(2)
      expect($gameServers.apiHistory).toHaveBeenCalledTimes(2)
    })

    it('should load the strip of a server again once its state changed', async () => {
      const $gameServers = mockGameServers()
      await renderPage()
      await flushPromises()

      $gameServers.apiList.mockResolvedValue(offlineServers())
      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
      await flushPromises()

      expect($gameServers.apiHistory).toHaveBeenCalledTimes(3)
      expect($gameServers.apiHistory).toHaveBeenLastCalledWith(1, 24)
    })

    it('should load an old strip again on the next update', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      const $gameServers = mockGameServers()
      await renderPage()
      await flushPromises()

      vi.setSystemTime(Date.now() + 5 * 60 * 1000)
      // a reload answers a new list, as the request does
      $gameServers.apiList.mockResolvedValue([...servers])
      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
      await flushPromises()

      expect($gameServers.apiHistory).toHaveBeenCalledTimes(4)
    })

    it('should keep the strip of the last request when an older answer arrives later', async () => {
      const $gameServers = mockGameServers()
      // replaced by the resolver of the first request, the default is never called
      let answerFirst: (value: unknown) => void = () => undefined
      $gameServers.apiHistory.mockImplementation((id: number) =>
        id === 1
          ? new Promise((resolve) => {
              answerFirst = resolve
            })
          : Promise.resolve({ events: [], onlineBefore: null }),
      )
      await renderPage()
      await flushPromises()
      const slowAnswer = answerFirst

      // the server went down, the second request answers at once with the outage
      $gameServers.apiHistory.mockResolvedValue({
        events: [{ online: false, at: hoursAgo(1) }],
        onlineBefore: true,
      })
      $gameServers.apiList.mockResolvedValue(offlineServers())
      publishLiveUpdate(LiveUpdateTopic.GAME_SERVERS)
      await flushPromises()
      expect(segmentsOf('Counter-Strike 2')[1]).toContain('bg-error')

      slowAnswer({ events: [], onlineBefore: true })
      await flushPromises()

      const classes = segmentsOf('Counter-Strike 2')
      expect(classes).toHaveLength(2)
      expect(classes[1]).toContain('bg-error')
    })
  })
})
