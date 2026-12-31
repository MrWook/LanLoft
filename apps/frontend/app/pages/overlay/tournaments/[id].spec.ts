// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createStandingRow,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import OverlayTournamentPage from './[id].vue'

const api = vi.hoisted(() => ({ apiDetails: vi.fn() }))
vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: () => api,
}))

const teams = [
  createTeam(1, { name: 'Alpha' }),
  createTeam(2, { name: 'Bravo' }),
]

const matchWith = (id: number, scores: [number | null, number | null]) =>
  createMatch(id, {
    status: TournamentMatchStatus.READY,
    teams: [
      createMatchTeam(1, 0, { score: scores[0] }),
      createMatchTeam(2, 1, { score: scores[1] }),
    ],
  })

const running = {
  tournament: { status: TournamentStatus.RUNNING },
  teams,
}

const renderPage = () => renderAsyncComponent(OverlayTournamentPage)

describe('overlay tournament page', () => {
  beforeEach(() => {
    useRoute().params.id = '7'
    api.apiDetails.mockReset()
  })

  it('shows the match on stream', async () => {
    api.apiDetails.mockResolvedValue(
      createDetails({
        ...running,
        matches: [matchWith(1, [null, null]), matchWith(2, [3, 1])],
        streamMatchId: 2,
      }),
    )

    await renderPage()

    expect(api.apiDetails).toHaveBeenCalledWith(7, expect.any(Function))
    const results = screen.getAllByTestId('overlay-match-result')
    expect(results.map((result) => result.textContent.trim())).toEqual([
      '3',
      '1',
    ])
  })

  it('follows the stream match live', async () => {
    api.apiDetails.mockResolvedValue(
      createDetails({
        ...running,
        matches: [matchWith(1, [0, 0]), matchWith(2, [3, 1])],
        streamMatchId: 1,
      }),
    )
    await renderPage()
    expect(screen.getAllByTestId('overlay-match-result')[0]).toHaveTextContent(
      '0',
    )

    api.apiDetails.mockResolvedValue(
      createDetails({
        ...running,
        matches: [matchWith(1, [0, 0]), matchWith(2, [3, 1])],
        streamMatchId: 2,
      }),
    )
    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)

    await waitFor(() =>
      expect(
        screen.getAllByTestId('overlay-match-result')[0],
      ).toHaveTextContent('3'),
    )
  })

  it('shows the bracket view', async () => {
    useRoute().query.view = 'bracket'
    api.apiDetails.mockResolvedValue(
      createDetails({ ...running, matches: [matchWith(1, [null, null])] }),
    )

    await renderPage()

    expect(screen.getByTestId('overlay-bracket')).toBeInTheDocument()
    expect(screen.queryByTestId('overlay-match')).not.toBeInTheDocument()
  })

  it('shows the standings of a round robin', async () => {
    useRoute().query.view = 'standings'
    api.apiDetails.mockResolvedValue(
      createDetails({
        ...running,
        tournament: {
          status: TournamentStatus.RUNNING,
          mode: TournamentMode.ROUND_ROBIN,
          settings: toServedTournamentSettings(TournamentMode.ROUND_ROBIN, {}),
        },
        standings: [createStandingRow(1), createStandingRow(2)],
      }),
    )

    await renderPage()

    expect(screen.getByTestId('overlay-standings')).toBeInTheDocument()
  })

  it('falls back on the match for an unknown view', async () => {
    useRoute().query.view = 'nonsense'
    api.apiDetails.mockResolvedValue(
      createDetails({ ...running, matches: [matchWith(1, [null, null])] }),
    )

    await renderPage()

    expect(screen.getByTestId('overlay-match')).toBeInTheDocument()
  })

  it('renders nothing for a tournament it cannot read', async () => {
    api.apiDetails.mockResolvedValue(null)

    await renderPage()

    expect(screen.getByTestId('overlay-tournament')).toBeEmptyDOMElement()
  })

  it('renders nothing for a draft', async () => {
    api.apiDetails.mockResolvedValue(
      createDetails({ tournament: { status: TournamentStatus.DRAFT } }),
    )

    await renderPage()

    expect(screen.getByTestId('overlay-tournament')).toBeEmptyDOMElement()
  })

  it('renders nothing for an id that is no number', async () => {
    useRoute().params.id = '7x'

    await renderPage()

    expect(api.apiDetails).not.toHaveBeenCalled()
    expect(screen.getByTestId('overlay-tournament')).toBeEmptyDOMElement()
  })

  it('empties the scene once the tournament is gone', async () => {
    api.apiDetails.mockResolvedValue(
      createDetails({ ...running, matches: [matchWith(1, [0, 0])] }),
    )
    await renderPage()
    expect(screen.getByTestId('overlay-match')).toBeInTheDocument()

    api.apiDetails.mockImplementation((_id: number, onNotFound: () => void) => {
      onNotFound()
      return Promise.resolve(null)
    })
    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)

    await waitFor(() => {
      expect(screen.getByTestId('overlay-tournament')).toBeEmptyDOMElement()
    })
  })

  it('keeps the last view when a reload fails', async () => {
    api.apiDetails.mockResolvedValue(
      createDetails({ ...running, matches: [matchWith(1, [0, 0])] }),
    )
    await renderPage()

    api.apiDetails.mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
    await waitFor(() => {
      expect(api.apiDetails).toHaveBeenCalledTimes(2)
    })

    expect(screen.getByTestId('overlay-match')).toBeInTheDocument()
  })
})
