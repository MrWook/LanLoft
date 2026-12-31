// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import {
  type CurrentTournamentsPayloadSchema,
  type TournamentMatchSummary,
} from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useUser from '~/composables/useUser'
import TournamentsSection from './TournamentsSection.vue'

vi.mock('~/composables/pages/gaming/useTournaments', () => ({
  default: vi.fn(),
}))

const home = 'pages.tournaments.home'
const stages = 'pages.tournaments.stages'
const matchStatuses = 'pages.tournaments.matchStatuses'

type SummaryTeam = TournamentMatchSummary['teams'][number]

const team = (teamId: number, name: string, isOwn = false): SummaryTeam => ({
  teamId,
  name,
  score: null,
  rank: null,
  isOwn,
})

// A match of round 2 of the 5 rounds of the CS2 Cup that is ready to be played, between the team of the user and Bravo
const createSummary = (
  overrides: Partial<TournamentMatchSummary> = {},
): TournamentMatchSummary => ({
  tournamentId: 7,
  tournamentName: 'CS2 Cup',
  matchId: 1,
  stage: TournamentMatchStage.BRACKET,
  group: null,
  round: 2,
  roundCount: 5,
  hasGrandFinal: false,
  status: TournamentMatchStatus.READY,
  server: null,
  teams: [team(1, 'Alpha', true), team(2, 'Bravo')],
  ...overrides,
})

const empty: CurrentTournamentsPayloadSchema = {
  ownMatches: [],
  liveMatches: [],
}

const mockCurrent = (
  payload: CurrentTournamentsPayloadSchema | null = empty,
) => {
  const $tournaments = { apiCurrent: vi.fn().mockResolvedValue(payload) }
  vi.mocked(useTournaments).mockReturnValue(
    $tournaments as unknown as ReturnType<typeof useTournaments>,
  )
  return $tournaments
}

const renderSection = (
  props: InstanceType<typeof TournamentsSection>['$props'] = {},
) => {
  return renderAsyncComponent(TournamentsSection, {
    props: { showMoreLink: '/gaming/tournaments', ...props },
    global: { mocks: { $t: translateWithParams } },
  })
}

const ownCard = () => screen.getByTestId('tournaments-ownMatches')
const liveCard = () => screen.getByTestId('tournaments-liveMatches')

describe('TournamentsSection', () => {
  beforeEach(() => {
    useUser().user.value.userId = null
  })

  describe('without matches', () => {
    it.each([
      ['an empty payload', empty],
      ['a failed request', null],
    ])('should render nothing for %s', async (_name, payload) => {
      mockCurrent(payload)

      const view = await renderSection()

      expect(view.container.textContent).toBe('')
      expect(screen.queryByRole('heading')).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('tournaments-section'),
      ).not.toBeInTheDocument()
      expect(screen.queryByTestId('layout-widget')).not.toBeInTheDocument()
    })
  })

  describe('with matches', () => {
    it('should head the section with the tournaments and the cards with what they show', async () => {
      mockCurrent({
        ownMatches: [createSummary()],
        liveMatches: [createSummary({ matchId: 2 })],
      })

      await renderSection()

      const headings = screen.getAllByRole('heading')
      expect(headings.map((heading) => heading.tagName)).toEqual([
        'H2',
        'H3',
        'H3',
      ])
      expect(headings.map((heading) => heading.textContent.trim())).toEqual([
        `${home}.header`,
        `${home}.ownMatches`,
        `${home}.liveMatches`,
      ])
    })

    it('should show only the card of the matches there are', async () => {
      mockCurrent({ ...empty, liveMatches: [createSummary()] })

      await renderSection()

      expect(liveCard()).toBeInTheDocument()
      expect(
        screen.queryByTestId('tournaments-ownMatches'),
      ).not.toBeInTheDocument()
    })

    it('should show only the next matches of a user whose tournaments have no live match', async () => {
      mockCurrent({ ...empty, ownMatches: [createSummary()] })

      await renderSection()

      expect(ownCard()).toBeInTheDocument()
      expect(
        screen.queryByTestId('tournaments-liveMatches'),
      ).not.toBeInTheDocument()
    })
  })

  describe('own matches', () => {
    it('should show the tournament, the round, the opponents and the server', async () => {
      mockCurrent({
        ...empty,
        ownMatches: [
          createSummary({
            server: '10.0.0.5:27015',
            teams: [
              team(1, 'Alpha', true),
              team(2, 'Bravo'),
              team(3, 'Charlie'),
            ],
          }),
        ],
      })

      await renderSection()

      const match = within(ownCard()).getByTestId('tournaments-match')
      expect(match).toHaveTextContent('CS2 Cup')
      expect(match).toHaveTextContent(`${stages}.round {"n":2}`)
      expect(
        within(match).getByTestId('tournaments-match-teams'),
      ).toHaveTextContent(`${home}.against {"names":"Bravo, Charlie"}`)
      expect(
        within(match).getByTestId('tournaments-match-teams'),
      ).not.toHaveTextContent('Alpha')
      expect(
        within(match).getByTestId('tournaments-match-server'),
      ).toHaveTextContent(`${home}.server {"address":"10.0.0.5:27015"}`)
    })

    it('should name the final of a bracket and the winners final of a bracket a grand final follows', async () => {
      mockCurrent({
        ...empty,
        ownMatches: [
          createSummary({ round: 5 }),
          createSummary({
            tournamentId: 8,
            matchId: 5,
            round: 3,
            roundCount: 3,
            hasGrandFinal: true,
          }),
        ],
      })

      await renderSection()

      const [final, winnersFinal] =
        within(ownCard()).getAllByTestId('tournaments-match')
      expect(final).toHaveTextContent(`${stages}.final`)
      expect(winnersFinal).toHaveTextContent(`${stages}.winnersFinal`)
    })

    it('should name no opponent while the match has none yet', async () => {
      mockCurrent({
        ...empty,
        ownMatches: [
          createSummary({
            status: TournamentMatchStatus.PENDING,
            teams: [team(1, 'Alpha', true)],
          }),
        ],
      })

      await renderSection()

      expect(
        screen.queryByTestId('tournaments-match-teams'),
      ).not.toBeInTheDocument()
      expect(screen.getByTestId('tournaments-match-status')).toHaveTextContent(
        `${matchStatuses}.pending`,
      )
    })

    it('should show no server for a match without one', async () => {
      mockCurrent({ ...empty, ownMatches: [createSummary({ server: null })] })

      await renderSection()

      expect(
        screen.queryByTestId('tournaments-match-server'),
      ).not.toBeInTheDocument()
    })

    it('should show one match for every tournament the user plays in', async () => {
      mockCurrent({
        ...empty,
        ownMatches: [
          createSummary(),
          createSummary({
            tournamentId: 8,
            tournamentName: 'Quake Duel',
            matchId: 5,
          }),
        ],
      })

      await renderSection()

      const matches = within(ownCard()).getAllByTestId('tournaments-match')
      expect(matches).toHaveLength(2)
      expect(matches[0]).toHaveTextContent('CS2 Cup')
      expect(matches[1]).toHaveTextContent('Quake Duel')
    })
  })

  describe('live matches', () => {
    it('should show the tournament, the round, all teams and the server', async () => {
      mockCurrent({
        ...empty,
        liveMatches: [
          createSummary({
            tournamentName: 'Quake Duel',
            stage: TournamentMatchStage.GROUP,
            group: 2,
            round: 1,
            server: '10.0.0.6:27016',
            teams: [team(3, 'Charlie'), team(4, 'Delta')],
          }),
        ],
      })

      await renderSection()

      const match = within(liveCard()).getByTestId('tournaments-match')
      expect(match).toHaveTextContent('Quake Duel')
      expect(match).toHaveTextContent(`${stages}.group {"name":"B"}`)
      expect(
        within(match).getByTestId('tournaments-match-teams'),
      ).toHaveTextContent('Charlie – Delta')
      expect(
        within(match).getByTestId('tournaments-match-server'),
      ).toHaveTextContent(`${home}.server {"address":"10.0.0.6:27016"}`)
    })

    it('should name every team of a free-for-all heat', async () => {
      mockCurrent({
        ...empty,
        liveMatches: [
          createSummary({
            teams: [team(1, 'Alpha'), team(2, 'Bravo'), team(3, 'Charlie')],
          }),
        ],
      })

      await renderSection()

      expect(screen.getByTestId('tournaments-match-teams')).toHaveTextContent(
        'Alpha – Bravo – Charlie',
      )
    })

    it('should link every match to the matches of its tournament', async () => {
      mockCurrent({
        ...empty,
        liveMatches: [
          createSummary({ tournamentId: 7, matchId: 1 }),
          createSummary({
            tournamentId: 8,
            tournamentName: 'Quake Duel',
            matchId: 5,
          }),
        ],
      })

      await renderSection()

      const links = within(liveCard()).getAllByRole('link')
      expect(links.map((link) => link.getAttribute('href'))).toEqual([
        '/gaming/tournaments/7?tab=matches',
        '/gaming/tournaments/8?tab=matches',
      ])
      expect(links[0]).toContainElement(
        within(liveCard()).getAllByTestId('tournaments-match')[0],
      )
    })

    it('should also link the own matches to their tournament', async () => {
      mockCurrent({
        ...empty,
        ownMatches: [createSummary({ tournamentId: 9 })],
      })

      await renderSection()

      expect(within(ownCard()).getByRole('link')).toHaveAttribute(
        'href',
        '/gaming/tournaments/9?tab=matches',
      )
    })
  })

  describe('status', () => {
    it.each(Object.values(TournamentMatchStatus))(
      'should tell the status %s in a chip',
      async (status) => {
        mockCurrent({ ...empty, liveMatches: [createSummary({ status })] })

        await renderSection()

        expect(
          screen.getByTestId('tournaments-match-status'),
        ).toHaveTextContent(`${matchStatuses}.${status}`)
      },
    )

    it.each([
      [TournamentMatchStatus.READY, 'text-success'],
      [TournamentMatchStatus.REPORTED, 'text-warning'],
      [TournamentMatchStatus.DISPUTED, 'text-error'],
    ])('should color the chip of a %s match', async (status, colorClass) => {
      mockCurrent({ ...empty, liveMatches: [createSummary({ status })] })

      await renderSection()

      expect(screen.getByTestId('tournaments-match-status')).toHaveClass(
        colorClass,
      )
    })

    it.each([TournamentMatchStatus.PENDING, TournamentMatchStatus.DONE])(
      'should leave the chip of a %s match plain',
      async (status) => {
        mockCurrent({ ...empty, liveMatches: [createSummary({ status })] })

        await renderSection()

        const chip = screen.getByTestId('tournaments-match-status')
        expect(chip.className).not.toMatch(/text-(success|warning|error)/)
      },
    )
  })

  describe('reloading', () => {
    it('should show the matches of a live update', async () => {
      const $tournaments = mockCurrent({
        ...empty,
        liveMatches: [createSummary()],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue({
        ...empty,
        liveMatches: [
          createSummary({ tournamentName: 'Quake Duel', matchId: 9 }),
        ],
      })

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect($tournaments.apiCurrent).toHaveBeenCalledTimes(2)
      const match = within(liveCard()).getByTestId('tournaments-match')
      expect(match).toHaveTextContent('Quake Duel')
      expect(match).not.toHaveTextContent('CS2 Cup')
    })

    it('should drop the section once the last tournament is over', async () => {
      const $tournaments = mockCurrent({
        ...empty,
        liveMatches: [createSummary()],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue(empty)

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(
        screen.queryByTestId('tournaments-section'),
      ).not.toBeInTheDocument()
    })

    it('should keep the shown matches when a reload fails', async () => {
      const $tournaments = mockCurrent({
        ownMatches: [createSummary()],
        liveMatches: [createSummary({ matchId: 2 })],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect($tournaments.apiCurrent).toHaveBeenCalledTimes(2)
      expect(
        within(ownCard()).getAllByTestId('tournaments-match'),
      ).toHaveLength(1)
      expect(
        within(liveCard()).getAllByTestId('tournaments-match'),
      ).toHaveLength(1)
    })

    it('should show the matches of a reload after a failed first load', async () => {
      const $tournaments = mockCurrent(null)
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue({
        ...empty,
        liveMatches: [createSummary()],
      })

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(liveCard()).toBeInTheDocument()
    })

    it('should ignore the live updates of other topics', async () => {
      const $tournaments = mockCurrent()
      await renderSection()

      publishLiveUpdate(LiveUpdateTopic.TIMETABLE)
      await flushPromises()

      expect($tournaments.apiCurrent).toHaveBeenCalledOnce()
    })

    it.each([
      ['logs in', null, 5],
      ['logs out', 5, null],
    ])(
      'should reload the matches when the user %s',
      async (_name, userIdBefore, userIdAfter) => {
        const { user } = useUser()
        user.value.userId = userIdBefore
        const $tournaments = mockCurrent()
        await renderSection()

        user.value.userId = userIdAfter
        await flushPromises()

        expect($tournaments.apiCurrent).toHaveBeenCalledTimes(2)
      },
    )

    // the next match belongs to the user who was logged in, whatever the reload of the new login answers
    it('should not keep the next match of the user who logged out when the reload fails', async () => {
      const { user } = useUser()
      user.value.userId = 5
      const $tournaments = mockCurrent({
        ownMatches: [createSummary()],
        liveMatches: [createSummary({ matchId: 2 })],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue(null)

      user.value.userId = null
      await flushPromises()

      expect(
        screen.queryByTestId('tournaments-ownMatches'),
      ).not.toBeInTheDocument()
      expect(
        within(liveCard()).getAllByTestId('tournaments-match'),
      ).toHaveLength(1)
    })

    it('should show the next match of the user who logged in', async () => {
      const $tournaments = mockCurrent({
        ...empty,
        liveMatches: [createSummary({ matchId: 2 })],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue({
        ownMatches: [createSummary({ tournamentName: 'Quake Duel' })],
        liveMatches: [createSummary({ matchId: 2 })],
      })

      useUser().user.value.userId = 5
      await flushPromises()

      expect(
        within(ownCard()).getByTestId('tournaments-match'),
      ).toHaveTextContent('Quake Duel')
    })
  })
})
