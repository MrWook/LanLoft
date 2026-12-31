// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import { defineComponent } from 'vue'
import type { TimetableActivity } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import type {
  ListPollsPayloadSchema,
  PollEntry,
} from '@repo/shared/src/api/general/poll/listPolls.schema'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import type {
  ListScreenPanelsPayload,
  ScreenPanelItem,
} from '@repo/shared/src/api/general/screen/screenPanels.schema'
import type { ScreenPanelEntry } from '@repo/shared/src/api/admin/settings/settingsTypes'
import type { ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { NowDutyPayloadSchema } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import type { CurrentTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import type { GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import { SCREEN_ROUTES } from '@repo/shared/src/api/screenRoutes'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import playChime from '~/utils/playChime'
import ScreenPage from './screen.vue'

vi.mock('~/composables/utils/useApiCall')
// jsdom has no Web Audio, the sound has its own spec
vi.mock('~/utils/playChime', () => ({
  default: vi.fn(),
  getAudioContext: () => ({ resume: () => Promise.resolve() }),
}))

const now = new Date('2019-11-22T13:00:00.000Z')

const running: TimetableActivity = {
  kind: 'entry',
  id: 1,
  title: 'CS2 Tournament',
  details: '',
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T15:00:00.000Z',
}
const upcoming: TimetableActivity = {
  kind: 'entry',
  id: 2,
  title: 'Quake Duel',
  details: '',
  start: '2019-11-22T17:30:00.000Z',
  end: '2019-11-22T18:30:00.000Z',
}

const announcement = (id: number, message: string): AnnouncementEntry => ({
  id,
  message,
  createdAt: '2019-11-22T12:00:00.000Z',
  personal: false,
  silent: false,
  takeoverUntil: null,
})

const takeoverIn = (
  id: number,
  message: string,
  seconds: number,
): AnnouncementEntry => ({
  ...announcement(id, message),
  createdAt: now.toISOString(),
  takeoverUntil: new Date(now.getTime() + seconds * 1000).toISOString(),
})

const match = (
  matchId: number,
  status: TournamentMatchStatus,
  teamNames = ['Alpha', 'Bravo'],
): TournamentMatchSummary => ({
  tournamentId: 1,
  tournamentName: 'CS2 Cup',
  matchId,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 1,
  roundCount: 3,
  hasGrandFinal: false,
  status,
  server: null,
  teams: teamNames.map((name, index) => ({
    teamId: index + 1,
    name,
    score: null,
    rank: null,
    isOwn: false,
  })),
})

// the player has its own spec, here it only tells whether the stream is offline
let isStreamOnline = true
let playerMounts = 0
const LivestreamPlayer = defineComponent({
  emits: ['offline'],
  mounted() {
    playerMounts += 1
    if (!isStreamOnline) {
      this.$emit('offline')
    }
  },
  render: () => null,
})

const panelCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(([url]) => url === '/general/screen/panels').length

const dutyCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(([url]) => url === '/general/duty/now').length

interface Data {
  timetable: TimetableActivity[]
  announcements: AnnouncementEntry[]
  tournaments: CurrentTournamentsPayloadSchema
  playing: GamesListPayloadSchema
  duty: NowDutyPayloadSchema
  polls: PollEntry[]
  seating: ListSeatingPayloadSchema
  sponsors: SponsorEntry[]
  screenPanels: ScreenPanelItem[]
  // the start of the next panel the public list still holds back
  screenPanelsNextShowFrom: string | null
}

const emptyData = (): Data => ({
  timetable: [],
  announcements: [],
  tournaments: { ownMatches: [], liveMatches: [] },
  playing: [],
  duty: { running: [], next: null, openTickets: 0 },
  polls: [],
  seating: { plan: null },
  sponsors: [],
  screenPanels: [],
  screenPanelsNextShowFrom: null,
})

let data: Data
let settingsResponse: unknown = null
// how far the server's clock is ahead of the one of the screen
let serverClockOffset = 0

const mockApi = () => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) => {
    const responses: Record<string, unknown> = {
      '/gaming/timetable': data.timetable,
      '/general/announcements': {
        serverTime: new Date(Date.now() + serverClockOffset).toISOString(),
        announcements: data.announcements,
        quiet: false,
      },
      '/gaming/tournaments/current': data.tournaments,
      '/gaming/playing/games': data.playing,
      '/general/duty/now': data.duty,
      '/general/poll': {
        serverTime: now.toISOString(),
        polls: data.polls,
      } satisfies ListPollsPayloadSchema,
      '/general/seating': data.seating,
      '/general/sponsors': { sponsors: data.sponsors },
      '/general/screen/panels': {
        panels: data.screenPanels,
        nextShowFrom: data.screenPanelsNextShowFrom,
      } satisfies ListScreenPanelsPayload,
      '/admin/settings': settingsResponse,
    }
    return responses[url] ?? null
  })
}

const configure = (panels: ScreenPanelEntry[], livestreamUrl = '') => {
  const { config } = useSettings().settings.value
  config.name = 'Frag Night'
  config.screenPanels = panels
  config.screenInterval = 5
  config.livestreamUrl = livestreamUrl
}

const renderPage = () =>
  renderAsyncComponent(ScreenPage, {
    // the panels are covered by their own specs, the page decides which one is on show and what it gets
    global: { stubs: { LivestreamPlayer } },
  })

describe('screen page', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'Date'],
    })
    vi.setSystemTime(now)
    data = emptyData()
    settingsResponse = null
    serverClockOffset = 0
    isStreamOnline = true
    playerMounts = 0
    mockApi()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should fall back to the party name and the clock when every panel is empty', async () => {
    configure([
      'nowNext',
      'announcement',
      'tournaments',
      'playing',
      'livestream',
    ])

    await renderPage()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Frag Night',
    )
    expect(screen.getByTestId('screen-clock-time')).toHaveTextContent('14:00')
    expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()
  })

  it('should show the running and the next entry on the first panel', async () => {
    configure(['nowNext', 'playing'])
    data.timetable = [upcoming, running]

    await renderPage()

    expect(screen.getByTestId('screen-now')).toHaveTextContent('CS2 Tournament')
    expect(screen.getByTestId('screen-next')).toHaveTextContent('Quake Duel')
    // the clock stays in the corner of every panel
    expect(screen.getByTestId('screen-clock-time')).toBeInTheDocument()
  })

  describe('with a screen clock that is off', () => {
    it('should show the clock of the server', async () => {
      configure(['nowNext'])
      // the kiosk runs two hours behind
      serverClockOffset = 2 * 60 * 60_000

      await renderPage()

      expect(screen.getByTestId('screen-clock-time')).toHaveTextContent('16:00')
    })

    it('should pick now and next by the server clock', async () => {
      configure(['nowNext'])
      data.timetable = [running, upcoming]
      // for the server the running entry ended an hour ago
      serverClockOffset = 3 * 60 * 60_000

      await renderPage()

      expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()
      expect(screen.getByTestId('screen-next')).toHaveTextContent('Quake Duel')
    })

    it('should tell the age of an announcement by the server clock', async () => {
      configure(['announcement'])
      data.announcements = [announcement(1, 'Welcome')]
      // the announcement of an hour ago is seven hours old for the server
      serverClockOffset = 6 * 60 * 60_000

      await renderPage()

      expect(screen.queryByText('Welcome')).not.toBeInTheDocument()
    })

    it('should show a custom panel by the server clock', async () => {
      data.screenPanels = [
        {
          id: 3,
          title: 'Wi-Fi',
          markup: 'Network LanLoft',
          imageUrl: null,
          showFrom: '2019-11-22T13:30:00.000Z',
          showUntil: null,
        },
      ]
      configure(['custom:3'])
      // for the server the window began ten minutes ago
      serverClockOffset = 40 * 60_000

      await renderPage()

      expect(screen.getByTestId('screen-custom-panel')).toBeInTheDocument()
    })
  })

  it('should show every entry that is running', async () => {
    configure(['nowNext'])
    data.timetable = [
      running,
      { ...running, id: 3, title: 'Rocket League Cup' },
      upcoming,
    ]

    await renderPage()

    const entries = screen.getAllByTestId('screen-now-entry')
    expect(entries).toHaveLength(2)
    expect(entries[1]).toHaveTextContent('Rocket League Cup')
  })

  it('should ask for the public announcements only and show the newest', async () => {
    configure(['announcement'])
    // the api sends the newest first
    data.announcements = [
      announcement(2, 'Pizza is here'),
      announcement(1, 'Welcome'),
    ]

    await renderPage()

    // a logged in admin on the kiosk would get their personal ones otherwise, crowding out the public ones
    expect(useApiCall).toHaveBeenCalledWith('/general/announcements', {
      query: { publicOnly: true },
    })
    expect(screen.getByText('Pizza is here')).toBeInTheDocument()
    expect(screen.queryByText('Welcome')).not.toBeInTheDocument()
  })

  it('should leave out an announcement older than six hours', async () => {
    configure(['announcement'])
    data.announcements = [
      { ...announcement(1, 'Welcome'), createdAt: '2019-11-22T06:59:00.000Z' },
    ]

    await renderPage()

    expect(screen.queryByText('Welcome')).not.toBeInTheDocument()
  })

  it('should show a new announcement at once instead of waiting its turn', async () => {
    configure(['nowNext', 'announcement'])
    data.timetable = [running]
    data.announcements = [announcement(1, 'Welcome')]
    await renderPage()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    data.announcements = [
      { ...announcement(2, 'Pizza is here'), createdAt: now.toISOString() },
      announcement(1, 'Welcome'),
    ]
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)

    await waitFor(() => {
      expect(screen.getByText('Pizza is here')).toBeInTheDocument()
    })
  })

  it('should not jump to an older announcement once the newest was deleted', async () => {
    configure(['nowNext', 'announcement'])
    data.timetable = [running]
    data.announcements = [
      { ...announcement(2, 'Pizza is here'), createdAt: now.toISOString() },
      announcement(1, 'Welcome'),
    ]
    await renderPage()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    data.announcements = [announcement(1, 'Welcome')]
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await vi.advanceTimersByTimeAsync(1000)

    expect(screen.getByTestId('screen-now')).toBeInTheDocument()
  })

  it('should list the live matches of the running tournaments', async () => {
    configure(['tournaments'])
    data.tournaments = {
      ownMatches: [],
      liveMatches: [match(4, TournamentMatchStatus.READY)],
    }

    await renderPage()

    expect(screen.getByTestId('screen-tournaments-match')).toHaveTextContent(
      'CS2 Cup',
    )
  })

  it('should leave out the matches that are not being played', async () => {
    configure(['tournaments'])
    data.tournaments = {
      ownMatches: [],
      liveMatches: [
        match(4, TournamentMatchStatus.REPORTED, ['Charlie', 'Delta']),
        match(5, TournamentMatchStatus.DISPUTED, ['Echo', 'Foxtrot']),
        match(6, TournamentMatchStatus.READY, []),
        match(7, TournamentMatchStatus.READY),
      ],
    }

    await renderPage()

    const shown = screen.getAllByTestId('screen-tournaments-match')
    expect(shown).toHaveLength(1)
    expect(shown[0]).toHaveTextContent('Alpha')
  })

  it('should count the tournaments as empty with no ready match', async () => {
    configure(['tournaments'])
    data.tournaments = {
      ownMatches: [],
      liveMatches: [match(4, TournamentMatchStatus.REPORTED)],
    }

    await renderPage()

    expect(
      screen.queryByTestId('screen-tournaments-match'),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should rotate to the next panel with content and skip the empty ones', async () => {
    configure(['nowNext', 'announcement', 'playing'])
    data.timetable = [running]
    data.playing = [
      {
        gameName: 'Quake',
        gamedigId: null,
        etiGameId: 'quake',
        playerAmount: 3,
        players: [],
      },
    ]

    await renderPage()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    await vi.advanceTimersByTimeAsync(5000)

    await waitFor(() => {
      expect(screen.getByTestId('screen-playing-game')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()
  })

  it('should move on at once when the panel on show empties', async () => {
    configure(['nowNext', 'playing'])
    data.timetable = [running]
    data.playing = [
      {
        gameName: 'Quake',
        gamedigId: null,
        etiGameId: 'quake',
        playerAmount: 3,
        players: [],
      },
    ]
    await renderPage()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    // the entry ends and nothing follows
    data.timetable = []
    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)

    await waitFor(() => {
      expect(screen.getByTestId('screen-playing-game')).toBeInTheDocument()
    })
  })

  it('should show data that arrives while the screen idles at once', async () => {
    configure(['nowNext'])
    await renderPage()
    expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()

    data.timetable = [running]
    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)

    await waitFor(() => {
      expect(screen.getByTestId('screen-now')).toBeInTheDocument()
    })
  })

  it('should show the QR code as a panel', async () => {
    configure(['qrCode'])

    await renderPage()

    expect(await screen.findByTestId('screen-qr-code')).toBeInTheDocument()
    expect(screen.queryByTestId('screen-qr-corner')).not.toBeInTheDocument()
  })

  it('should show the corner when screenQrCorner is on', async () => {
    configure(['nowNext'])
    data.timetable = [running]
    useSettings().settings.value.config.screenQrCorner = true

    await renderPage()

    expect(await screen.findByTestId('screen-qr-corner')).toBeInTheDocument()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()
  })

  it('should hide the corner by default', async () => {
    configure(['nowNext'])
    data.timetable = [running]

    await renderPage()

    expect(screen.getByTestId('screen-now')).toBeInTheDocument()
    expect(screen.queryByTestId('screen-qr-corner')).not.toBeInTheDocument()
  })

  it('should leave out the corner on the QR code panel, which shows the same code', async () => {
    configure(['qrCode'])
    useSettings().settings.value.config.screenQrCorner = true

    await renderPage()

    expect(await screen.findByTestId('screen-qr-code')).toBeInTheDocument()
    expect(screen.queryByTestId('screen-qr-corner')).not.toBeInTheDocument()
  })

  // plugins/settingsAndPermissions refetches the settings on SETTINGS for the whole app
  it('should follow the settings when they change', async () => {
    configure(['nowNext'])
    data.timetable = [running]
    settingsResponse = {
      settings: {
        lanPartyStart: '2019-11-22T10:00:00.000Z',
        lanPartyEnd: '2019-11-24T10:00:00.000Z',
        language: 'de',
        name: 'Frag Night',
        livestreamUrl: 'http://stream.lan/live/lanloft.flv',
        timeZone: 'Europe/Berlin',
        screenPanels: 'livestream',
        screenInterval: '5',
      },
      menu: [],
    }
    await renderPage()
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    await useSettings().getSettings()

    await waitFor(() => {
      expect(screen.getByTestId('screen-livestream')).toBeInTheDocument()
    })
  })

  const poll = (expires: string): PollEntry => ({
    id: 1,
    title: 'Next game',
    description: '',
    expires,
    createdAt: '2019-11-22T09:00:00.000Z',
    multiSelect: false,
    items: [
      { id: 1, name: 'Quake', votes: null },
      { id: 2, name: 'Unreal', votes: null },
    ],
    voters: 4,
    ownVotes: [],
  })

  it('should skip the poll panel without a poll', async () => {
    configure(['poll'])

    await renderPage()

    expect(screen.queryByTestId('screen-poll-title')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should show the open poll and follow its topic', async () => {
    configure(['poll'])
    await renderPage()
    expect(screen.queryByTestId('screen-poll-title')).not.toBeInTheDocument()

    data.polls = [poll('2019-11-22T15:00:00.000Z')]
    publishLiveUpdate(LiveUpdateTopic.POLLS)

    await waitFor(() => {
      expect(screen.getByTestId('screen-poll-title')).toHaveTextContent(
        'Next game',
      )
    })
  })

  it('should turn the poll panel empty an hour after the poll closed without a reload', async () => {
    configure(['poll'])
    // closed 30 minutes ago
    data.polls = [
      {
        ...poll('2019-11-22T12:30:00.000Z'),
        items: [
          { id: 1, name: 'Quake', votes: 3 },
          { id: 2, name: 'Unreal', votes: 1 },
        ],
      },
    ]
    await renderPage()
    expect(screen.getAllByTestId('screen-poll-result')).toHaveLength(2)

    await vi.advanceTimersByTimeAsync(31 * 60_000)

    await waitFor(() => {
      expect(screen.queryByTestId('screen-poll-result')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should refetch the poll when it closes while the screen is open', async () => {
    configure(['poll'])
    // closes in a minute, the open list carries no counts
    data.polls = [poll('2019-11-22T13:01:00.000Z')]
    await renderPage()
    expect(screen.getAllByTestId('screen-poll-option')).toHaveLength(2)

    data.polls = [
      {
        ...poll('2019-11-22T13:01:00.000Z'),
        items: [
          { id: 1, name: 'Quake', votes: 3 },
          { id: 2, name: 'Unreal', votes: 1 },
        ],
      },
    ]
    await vi.advanceTimersByTimeAsync(61_000)

    await waitFor(() => {
      expect(screen.getAllByTestId('screen-poll-result')[0]).toHaveTextContent(
        '3',
      )
    })
    expect(screen.getAllByTestId('screen-poll-winner')).toHaveLength(1)
  })

  const seatingPlan = (): ListSeatingPayloadSchema => ({
    plan: {
      id: 1,
      name: 'Halle',
      widthCm: 1200,
      depthCm: 1960,
      isActive: true,
      version: 0,
      elements: [
        {
          id: 2,
          kind: SeatingElementKind.TABLE,
          label: '',
          x: 130,
          y: 160,
          widthCm: 80,
          depthCm: 180,
          seats: [
            {
              id: 3,
              side: SeatingSide.LEFT,
              position: 0,
              label: '1',
              occupant: {
                id: 4,
                username: 'anna',
                nickname: null,
                clanTag: 'LAN',
              },
            },
          ],
        },
      ],
    },
  })

  it('should skip the seating panel without an active plan', async () => {
    configure(['seating'])

    await renderPage()

    expect(screen.queryByTestId('screen-seating-seat')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should show the seating plan and follow its topic', async () => {
    configure(['seating'])
    await renderPage()
    expect(screen.queryByTestId('screen-seating-seat')).not.toBeInTheDocument()

    data.seating = seatingPlan()
    publishLiveUpdate(LiveUpdateTopic.SEATING)

    await waitFor(() => {
      expect(screen.getByTestId('screen-seating-name')).toHaveTextContent(
        '[LAN] anna',
      )
    })
  })

  it('should skip the sponsors panel without sponsors', async () => {
    configure(['sponsors'])

    await renderPage()

    expect(screen.queryByTestId('screen-sponsor-name')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should show the sponsors and follow their topic', async () => {
    data.sponsors = [{ id: 1, name: 'ACME', link: null, logoUrl: null }]
    configure(['sponsors'])
    await renderPage()
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent('ACME')

    data.sponsors = [{ id: 2, name: 'Globex', link: null, logoUrl: null }]
    publishLiveUpdate(LiveUpdateTopic.SPONSORS)

    await waitFor(() => {
      expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
        'Globex',
      )
    })
  })

  describe('custom panels', () => {
    const customPanel = (
      fields: Partial<ScreenPanelItem> = {},
    ): ScreenPanelItem => ({
      id: 3,
      title: 'Wi-Fi',
      markup: 'Network LanLoft',
      imageUrl: null,
      showFrom: null,
      showUntil: null,
      ...fields,
    })

    it('should show a custom panel the list knows', async () => {
      data.screenPanels = [customPanel()]
      configure(['custom:3'])

      await renderPage()

      expect(screen.getByTestId('screen-custom-panel')).toHaveTextContent(
        'Wi-Fi',
      )
    })

    it('should skip a custom panel the list does not know', async () => {
      data.screenPanels = [customPanel()]
      configure(['custom:9'])

      await renderPage()

      expect(
        screen.queryByTestId('screen-custom-panel'),
      ).not.toBeInTheDocument()
    })

    it('should idle instead of showing the default panels while the list holds none of the picked ones', async () => {
      // the server holds back a panel that has not started yet, so the list lacks the only panel the setting names
      data.timetable = [upcoming, running]
      configure(['custom:3'])

      await renderPage()

      expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()
      expect(screen.getByTestId('screen-clock-time')).toHaveTextContent('14:00')
    })

    it('should fetch the panels again once the next one starts, without a reload', async () => {
      // the server holds a panel back until its window begins and names that start instead
      data.screenPanelsNextShowFrom = '2019-11-22T13:01:00.000Z'
      configure(['custom:3'])
      await renderPage()
      expect(
        screen.queryByTestId('screen-custom-panel'),
      ).not.toBeInTheDocument()

      data.screenPanels = [
        customPanel({ showFrom: '2019-11-22T13:01:00.000Z' }),
      ]
      data.screenPanelsNextShowFrom = null
      await vi.advanceTimersByTimeAsync(60_000)

      await waitFor(() => {
        expect(screen.getByTestId('screen-custom-panel')).toBeInTheDocument()
      })
    })

    it('should not fetch the panels again before the next one starts', async () => {
      data.screenPanelsNextShowFrom = '2019-11-22T13:10:00.000Z'
      configure(['custom:3'])
      await renderPage()

      await vi.advanceTimersByTimeAsync(60_000)

      expect(panelCalls()).toBe(1)
    })

    it('should follow the screen panels topic', async () => {
      configure(['custom:3'])
      await renderPage()
      expect(
        screen.queryByTestId('screen-custom-panel'),
      ).not.toBeInTheDocument()

      data.screenPanels = [customPanel()]
      publishLiveUpdate(LiveUpdateTopic.SCREEN_PANELS)

      await waitFor(() => {
        expect(screen.getByTestId('screen-custom-panel')).toBeInTheDocument()
      })
    })
  })

  it('should count the livestream as empty without a url and show it with one', async () => {
    configure(['livestream'])
    await renderPage()
    expect(screen.queryByTestId('screen-livestream')).not.toBeInTheDocument()
  })

  it('should show the livestream when there is a url', async () => {
    configure(['livestream'], 'http://stream.lan/live/lanloft.flv')

    await renderPage()

    expect(screen.getByTestId('screen-livestream')).toBeInTheDocument()
  })

  it('should leave an offline livestream out for a while and then try it again', async () => {
    configure(['livestream'], 'http://stream.lan/live/lanloft.flv')
    isStreamOnline = false

    await renderPage()

    // nobody can press retry on the screen, so it moves on at once, here to the name and the clock
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
    })
    expect(screen.queryByTestId('screen-livestream')).not.toBeInTheDocument()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(screen.queryByTestId('screen-livestream')).not.toBeInTheDocument()

    isStreamOnline = true
    await vi.advanceTimersByTimeAsync(65_000)

    await waitFor(() => {
      expect(screen.getByTestId('screen-livestream')).toBeInTheDocument()
    })
  })

  it('should keep the livestream running between its slots instead of connecting again', async () => {
    configure(['livestream', 'nowNext'], 'http://stream.lan/live/lanloft.flv')
    data.timetable = [running]

    await renderPage()
    expect(screen.getByTestId('screen-livestream')).toBeVisible()

    await vi.advanceTimersByTimeAsync(5000)
    await waitFor(() => {
      expect(screen.getByTestId('screen-now')).toBeInTheDocument()
    })
    expect(screen.getByTestId('screen-livestream')).not.toBeVisible()

    await vi.advanceTimersByTimeAsync(5000)
    await waitFor(() => {
      expect(screen.getByTestId('screen-livestream')).toBeVisible()
    })
    expect(playerMounts).toBe(1)
  })

  it('should leave the corner clock off the livestream', async () => {
    configure(['livestream'], 'http://stream.lan/live/lanloft.flv')

    await renderPage()

    expect(screen.getByTestId('screen-livestream')).toBeVisible()
    expect(screen.queryByTestId('screen-clock-time')).not.toBeInTheDocument()
  })

  it('should tell since when the screen is offline and drop it once it is back', async () => {
    configure(['nowNext'])
    data.timetable = [running]
    await renderPage()
    expect(screen.queryByTestId('screen-offline')).not.toBeInTheDocument()

    // the kiosk lost the network: the live updates are down (as the fake starts) and the next reload fails; the poll
    // runs on a real timeout here, so the reload is started by hand
    vi.mocked(useApiCall).mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)

    await waitFor(() => {
      expect(screen.getByTestId('screen-offline')).toHaveTextContent(
        'pages.screen.offline',
      )
    })
    // the last data stays on show under the marker
    expect(screen.getByTestId('screen-now')).toBeInTheDocument()

    mockApi()
    publishLiveUpdate(LiveUpdateTopic.TIMETABLE)

    await waitFor(() => {
      expect(screen.queryByTestId('screen-offline')).not.toBeInTheDocument()
    })
  })

  it('should try a new livestream url at once', async () => {
    configure(['livestream', 'nowNext'], 'http://stream.lan/live/lanloft.flv')
    data.timetable = [running]
    isStreamOnline = false
    await renderPage()
    await waitFor(() => {
      expect(screen.getByTestId('screen-now')).toBeInTheDocument()
    })

    isStreamOnline = true
    useSettings().settings.value.config.livestreamUrl =
      'http://stream.lan/live/other.flv'
    await vi.advanceTimersByTimeAsync(5000)

    await waitFor(() => {
      expect(screen.getByTestId('screen-livestream')).toBeInTheDocument()
    })
  })

  it('should show the running duty shifts and follow the duty live updates', async () => {
    configure(['duty'])
    await renderPage()
    expect(screen.queryByTestId('screen-duty-running')).not.toBeInTheDocument()

    data.duty = {
      running: [
        {
          title: 'Bar',
          displayName: 'Gordon',
          start: '2019-11-22T12:00:00.000Z',
          end: '2019-11-22T14:00:00.000Z',
        },
      ],
      next: null,
      openTickets: 0,
    }
    publishLiveUpdate(LiveUpdateTopic.DUTY)

    await waitFor(() => {
      expect(screen.getByTestId('screen-duty-running')).toHaveTextContent('Bar')
    })
  })

  it('refreshes the duty panel on a help desk push', async () => {
    configure(['duty'])
    data.duty = {
      running: [
        {
          title: 'Bar',
          displayName: 'Gordon',
          start: '2019-11-22T12:00:00.000Z',
          end: '2019-11-22T14:00:00.000Z',
        },
      ],
      next: null,
      openTickets: 0,
    }
    await renderPage()
    expect(
      screen.queryByTestId('screen-duty-help-desk'),
    ).not.toBeInTheDocument()

    data.duty = { ...data.duty, openTickets: 2 }
    publishLiveUpdate(LiveUpdateTopic.HELP_DESK)

    await waitFor(() => {
      expect(screen.getByTestId('screen-duty-help-desk')).toBeInTheDocument()
    })
  })

  it('does not skip the duty panel when only help requests are open', async () => {
    configure(['duty'])
    data.duty = { running: [], next: null, openTickets: 2 }
    await renderPage()

    expect(screen.getByTestId('screen-duty-help-desk')).toBeInTheDocument()
  })

  it('should drop a duty shift once it ends, without a duty live update', async () => {
    configure(['duty'])
    data.duty = {
      running: [
        {
          title: 'Bar',
          displayName: 'Gordon',
          start: '2019-11-22T12:00:00.000Z',
          end: '2019-11-22T14:00:00.000Z',
        },
      ],
      next: null,
      openTickets: 0,
    }
    await renderPage()
    expect(screen.getByTestId('screen-duty-running')).toHaveTextContent('Bar')

    // the server answers with the shift gone from the moment it ended
    data.duty = { running: [], next: null, openTickets: 0 }
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)

    await waitFor(() => {
      expect(
        screen.queryByTestId('screen-duty-running'),
      ).not.toBeInTheDocument()
    })
  })

  it('should keep asking for a duty change the server has not seen yet only now and then', async () => {
    configure(['duty'])
    data.duty = {
      running: [
        {
          title: 'Bar',
          displayName: 'Gordon',
          start: '2019-11-22T12:00:00.000Z',
          end: '2019-11-22T14:00:00.000Z',
        },
      ],
      next: null,
      openTickets: 0,
    }
    await renderPage()
    expect(dutyCalls()).toBe(1)

    // the server still answers with the shift that has ended, e.g. its clock is a little behind
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 + 5000)
    expect(dutyCalls()).toBe(2)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(dutyCalls()).toBe(2)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(dutyCalls()).toBe(3)
  })

  it('should call only the screen routes, which the backend serves without a permission', async () => {
    configure([
      'nowNext',
      'announcement',
      'tournaments',
      'playing',
      'duty',
      'livestream',
    ])

    await renderPage()
    const urls = () => vi.mocked(useApiCall).mock.calls.map(([url]) => url)
    const loaded = urls().length
    publishLiveUpdate(
      LiveUpdateTopic.TIMETABLE,
      LiveUpdateTopic.ANNOUNCEMENTS,
      LiveUpdateTopic.TOURNAMENTS,
      LiveUpdateTopic.PLAYING,
      LiveUpdateTopic.DUTY,
    )

    await waitFor(() => {
      expect(urls().length).toBeGreaterThan(loaded)
    })
    for (const url of urls()) {
      expect(SCREEN_ROUTES).toContain(url)
    }
  })
  describe('with a takeover', () => {
    const message = () => screen.queryByTestId('screen-takeover-message')

    beforeEach(() => {
      // the release is a timeout, which the other tests leave real
      vi.useRealTimers()
      vi.useFakeTimers({
        toFake: [
          'setInterval',
          'clearInterval',
          'setTimeout',
          'clearTimeout',
          'Date',
        ],
      })
      vi.setSystemTime(now)
    })

    it('holds on a new takeover', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      await renderPage()
      expect(message()).not.toBeInTheDocument()

      data.announcements = [takeoverIn(1, 'Food is here', 60)]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)

      await waitFor(() => {
        expect(message()).toHaveTextContent('Food is here')
      })
      await vi.advanceTimersByTimeAsync(30_000)
      expect(message()).toHaveTextContent('Food is here')
      await vi.advanceTimersByTimeAsync(31_000)
      expect(message()).not.toBeInTheDocument()
    })

    it('holds for the remaining time on a first load', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [takeoverIn(1, 'Food is here', 30)]

      await renderPage()

      expect(message()).toHaveTextContent('Food is here')
      await vi.advanceTimersByTimeAsync(29_000)
      expect(message()).toBeInTheDocument()
      await vi.advanceTimersByTimeAsync(2_000)
      expect(message()).not.toBeInTheDocument()
    })

    it('does not hold after the window', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [takeoverIn(1, 'Food is here', -1)]

      await renderPage()

      expect(message()).not.toBeInTheDocument()
    })

    it('compares with the server clock', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      // the server is two minutes ahead, so for it the takeover is long over, and for this screen's clock it is not
      serverClockOffset = 120_000
      data.announcements = [takeoverIn(1, 'Food is here', 60)]

      await renderPage()

      expect(message()).not.toBeInTheDocument()
    })

    it('releases on the end', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [takeoverIn(1, 'Food is here', 300)]
      await renderPage()
      expect(message()).toBeInTheDocument()

      data.announcements = [{ ...announcement(1, 'Food is here') }]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)

      await waitFor(() => {
        expect(message()).not.toBeInTheDocument()
      })
    })

    it('keeps the newer takeover when the older ends', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [
        takeoverIn(2, 'Newer', 300),
        takeoverIn(1, 'Older', 120),
      ]
      await renderPage()
      expect(message()).toHaveTextContent('Newer')

      data.announcements = [
        takeoverIn(2, 'Newer', 300),
        announcement(1, 'Older'),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await vi.advanceTimersByTimeAsync(1000)

      expect(message()).toHaveTextContent('Newer')
    })

    it('asks for a click to enable the sound until it happened', async () => {
      configure(['nowNext'])
      data.timetable = [running]
      data.announcements = []
      vi.mocked(playChime).mockClear()
      await renderPage()
      expect(screen.getByTestId('screen-enable-sound')).toBeInTheDocument()

      data.announcements = [takeoverIn(1, 'Before the click', 300)]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('Before the click')
      })
      expect(playChime).not.toHaveBeenCalled()

      await fireEvent.click(
        screen.getByTestId('screen-enable-sound').closest('.screen-page') ??
          document.body,
      )
      await waitFor(() => {
        expect(
          screen.queryByTestId('screen-enable-sound'),
        ).not.toBeInTheDocument()
      })
      data.announcements = [
        takeoverIn(2, 'After the click', 300),
        takeoverIn(1, 'Before the click', 300),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('After the click')
      })
      expect(playChime).toHaveBeenCalledOnce()
    })

    it('goes back to an older takeover that still runs when the newer one ran out, and not again on a later refresh', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [takeoverIn(1, 'Long one', 600)]
      await renderPage()
      await fireEvent.click(
        screen.getByTestId('screen-enable-sound').closest('.screen-page') ??
          document.body,
      )
      data.announcements = [
        takeoverIn(2, 'Food is here', 30),
        takeoverIn(1, 'Long one', 600),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('Food is here')
      })
      vi.mocked(playChime).mockClear()

      // the newer one runs out, the older one still runs, as it does for a screen that loads now
      await vi.advanceTimersByTimeAsync(31_000)
      expect(message()).toHaveTextContent('Long one')

      // an ordinary announcement then changes nothing about what is on show, and has no chime of the older one
      data.announcements = [
        announcement(3, 'Ordinary'),
        takeoverIn(2, 'Food is here', 30),
        takeoverIn(1, 'Long one', 600),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await vi.advanceTimersByTimeAsync(1000)
      expect(message()).toHaveTextContent('Long one')
      expect(playChime).not.toHaveBeenCalled()
    })

    it('has no second chime for an older takeover when the newer one ends early or is deleted', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = []
      await renderPage()
      await fireEvent.click(
        screen.getByTestId('screen-enable-sound').closest('.screen-page') ??
          document.body,
      )
      vi.mocked(playChime).mockClear()

      data.announcements = [takeoverIn(1, 'Long one', 600)]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('Long one')
      })
      data.announcements = [
        takeoverIn(2, 'Food is here', 300),
        takeoverIn(1, 'Long one', 600),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('Food is here')
      })
      expect(playChime).toHaveBeenCalledTimes(2)

      // an admin ends the newer one early, the refresh brings back the older one without a chime
      data.announcements = [
        { ...takeoverIn(2, 'Food is here', 300), takeoverUntil: null },
        takeoverIn(1, 'Long one', 600),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('Long one')
      })

      // deleting the newer one changes nothing either
      data.announcements = [takeoverIn(1, 'Long one', 600)]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await vi.advanceTimersByTimeAsync(1000)
      expect(message()).toHaveTextContent('Long one')
      expect(playChime).toHaveBeenCalledTimes(2)
    })

    it('chimes for a new takeover after a restore brought back lower ids', async () => {
      configure(['nowNext', 'announcement'])
      data.timetable = [running]
      data.announcements = [takeoverIn(7, 'Before the restore', 30)]
      await renderPage()
      await fireEvent.click(
        screen.getByTestId('screen-enable-sound').closest('.screen-page') ??
          document.body,
      )
      await vi.advanceTimersByTimeAsync(31_000)
      expect(message()).not.toBeInTheDocument()
      vi.mocked(playChime).mockClear()

      // the restored backup knows only up to id 3, and the screen, which got no reload, refetches after the restart
      data.announcements = [announcement(3, 'Restored')]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await vi.advanceTimersByTimeAsync(1000)

      data.announcements = [
        takeoverIn(4, 'After the restore', 300),
        announcement(3, 'Restored'),
      ]
      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await waitFor(() => {
        expect(message()).toHaveTextContent('After the restore')
      })
      expect(playChime).toHaveBeenCalledOnce()
    })
  })
})
