// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import type {
  CurrentTournamentsPayloadSchema,
  TournamentMatchSummary,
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

const liveCard = () => screen.getByTestId('tournaments-liveMatches')

describe('TournamentsSection', () => {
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
        ...empty,
        liveMatches: [createSummary({ matchId: 2 })],
      })

      await renderSection()

      const headings = screen.getAllByRole('heading')
      expect(headings.map((heading) => heading.tagName)).toEqual(['H2', 'H3'])
      expect(headings.map((heading) => heading.textContent.trim())).toEqual([
        `${home}.header`,
        `${home}.liveMatches`,
      ])
    })

    it('should show no own-match group, even when the payload has own matches', async () => {
      mockCurrent({
        ownMatches: [createSummary()],
        liveMatches: [createSummary({ matchId: 2 })],
      })

      await renderSection()

      expect(liveCard()).toBeInTheDocument()
      expect(
        screen.queryByTestId('tournaments-ownMatches'),
      ).not.toBeInTheDocument()
      expect(screen.queryByText(`${home}.ownMatches`)).not.toBeInTheDocument()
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
      // beside the link, as a click on it opens the tournament
      const copy = within(liveCard()).getByTestId('copy-to-clipboard')
      expect(match).not.toContainElement(copy)
    })

    it('should offer no copy button for a match without a server', async () => {
      mockCurrent({
        ...empty,
        liveMatches: [createSummary({ server: null })],
      })

      await renderSection()

      expect(
        within(liveCard()).queryByTestId('copy-to-clipboard'),
      ).not.toBeInTheDocument()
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
        ...empty,
        liveMatches: [createSummary({ matchId: 2 })],
      })
      await renderSection()
      $tournaments.apiCurrent.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect($tournaments.apiCurrent).toHaveBeenCalledTimes(2)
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
  })
})
