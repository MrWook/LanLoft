// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import { type TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import { type AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { type NowDutyPayloadSchema } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import { type CurrentTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import { type GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import ScreenPage from './screen.vue'

vi.mock('~/composables/utils/useApiCall')

// the routes without isPermissionNeeded, which a logged out visitor may call
const PUBLIC_ROUTES = [
  '/gaming/timetable',
  '/general/announcements',
  '/gaming/tournaments/current',
  '/gaming/playing/games',
  '/general/duty/now',
]

const now = new Date('2019-11-22T13:00:00.000Z')

const running: TimetableEntry = {
  id: 1,
  title: 'CS2 Tournament',
  details: '',
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T15:00:00.000Z',
}
const upcoming: TimetableEntry = {
  id: 2,
  title: 'Quake Duel',
  details: '',
  start: '2019-11-22T17:30:00.000Z',
  end: '2019-11-22T18:30:00.000Z',
}

const announcement = (
  id: number,
  message: string,
  personal: boolean,
): AnnouncementEntry => ({
  id,
  message,
  createdAt: '2019-11-22T12:00:00.000Z',
  personal,
})

interface Data {
  timetable: TimetableEntry[]
  announcements: AnnouncementEntry[]
  tournaments: CurrentTournamentsPayloadSchema
  playing: GamesListPayloadSchema
  duty: NowDutyPayloadSchema
}

const emptyData = (): Data => ({
  timetable: [],
  announcements: [],
  tournaments: { ownMatches: [], liveMatches: [] },
  playing: [],
  duty: { running: [], next: null },
})

let data: Data
let settingsResponse: unknown = null

const mockApi = () => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) => {
    const responses: Record<string, unknown> = {
      '/gaming/timetable': data.timetable,
      '/general/announcements': {
        serverTime: now.toISOString(),
        announcements: data.announcements,
      },
      '/gaming/tournaments/current': data.tournaments,
      '/gaming/playing/games': data.playing,
      '/general/duty/now': data.duty,
      '/admin/settings': settingsResponse,
    }
    return responses[url] ?? null
  })
}

const configure = (
  panels: (
    | 'nowNext'
    | 'announcement'
    | 'tournaments'
    | 'playing'
    | 'livestream'
    | 'duty'
  )[],
  livestreamUrl = '',
) => {
  const { config } = useSettings().settings.value
  config.name = 'Frag Night'
  config.screenPanels = panels
  config.screenInterval = 5
  config.livestreamUrl = livestreamUrl
}

const renderPage = () =>
  renderAsyncComponent(ScreenPage, {
    // the panels are covered by their own specs, the page decides which one is on show and what it gets
    global: { stubs: { LivestreamPlayer: true } },
  })

describe('screen page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(now)
    data = emptyData()
    settingsResponse = null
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

  it('should skip targeted announcements and show the newest public one', async () => {
    configure(['announcement'])
    // the api sends the newest first, the newest here is targeted at the admin on the kiosk
    data.announcements = [
      announcement(3, 'Your seat changed', true),
      announcement(2, 'Pizza is here', false),
      announcement(1, 'Welcome', false),
    ]

    await renderPage()

    expect(screen.getByText('Pizza is here')).toBeInTheDocument()
    expect(screen.queryByText('Your seat changed')).not.toBeInTheDocument()
  })

  it('should count only targeted announcements as none', async () => {
    configure(['announcement'])
    data.announcements = [announcement(3, 'Your seat changed', true)]

    await renderPage()

    expect(screen.queryByText('Your seat changed')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })

  it('should list the live matches of the running tournaments', async () => {
    configure(['tournaments'])
    data.tournaments = {
      ownMatches: [],
      liveMatches: [
        {
          tournamentId: 1,
          tournamentName: 'CS2 Cup',
          matchId: 4,
          stage: TournamentMatchStage.BRACKET,
          group: null,
          round: 1,
          roundCount: 3,
          hasGrandFinal: false,
          status: TournamentMatchStatus.READY,
          server: null,
          teams: [
            { teamId: 1, name: 'Alpha', score: null, rank: null, isOwn: false },
            { teamId: 2, name: 'Bravo', score: null, rank: null, isOwn: false },
          ],
        },
      ],
    }

    await renderPage()

    expect(screen.getByTestId('screen-tournaments-match')).toHaveTextContent(
      'CS2 Cup',
    )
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

  it('should refetch the settings and follow them when they change', async () => {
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

    publishLiveUpdate(LiveUpdateTopic.SETTINGS)

    await waitFor(() => {
      expect(screen.getByTestId('screen-livestream')).toBeInTheDocument()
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
    }
    publishLiveUpdate(LiveUpdateTopic.DUTY)

    await waitFor(() => {
      expect(screen.getByTestId('screen-duty-running')).toHaveTextContent('Bar')
    })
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
    }
    await renderPage()
    expect(screen.getByTestId('screen-duty-running')).toHaveTextContent('Bar')

    // the server answers with the shift gone from the moment it ended
    data.duty = { running: [], next: null }
    await vi.advanceTimersByTimeAsync(2 * 60 * 60 * 1000)

    await waitFor(() => {
      expect(
        screen.queryByTestId('screen-duty-running'),
      ).not.toBeInTheDocument()
    })
  })

  it('should call only routes that need no permission', async () => {
    configure(['nowNext', 'announcement', 'tournaments', 'playing', 'duty'])

    await renderPage()

    const urls = vi.mocked(useApiCall).mock.calls.map(([url]) => url)
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) {
      expect(PUBLIC_ROUTES).toContain(url)
    }
  })
})
