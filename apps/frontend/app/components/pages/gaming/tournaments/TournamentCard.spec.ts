// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import type { TournamentListEntry } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import TournamentCard from './TournamentCard.vue'

const tournament: TournamentListEntry = {
  id: 7,
  name: 'CS2 Cup',
  gameName: 'Counter-Strike 2',
  gameEtiId: 'cs2',
  mode: TournamentMode.SINGLE_ELIMINATION,
  status: TournamentStatus.REGISTRATION,
  startsAt: '2019-11-22T18:00:00.000Z',
  teamSize: 5,
  maxTeams: 16,
  teamCount: 8,
  matchSize: 2,
}

const renderCard = (values: Partial<TournamentListEntry> = {}) => {
  return renderComponent(TournamentCard, {
    props: { tournament: { ...tournament, ...values } },
    global: {
      mocks: {
        // with the parameters, so the specs see what the card puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

describe('TournamentCard', () => {
  it('should link the name to the tournament', () => {
    renderCard()

    expect(screen.getByTestId('tournament-card')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CS2 Cup' })).toHaveAttribute(
      'href',
      '/gaming/tournaments/7',
    )
  })

  it('should show the mode, the status and when it starts', () => {
    renderCard()

    expect(screen.getByTestId('tournament-mode')).toHaveTextContent(
      'pages.tournaments.modes.singleElimination',
    )
    expect(screen.getByTestId('tournament-status')).toHaveTextContent(
      'pages.tournaments.statuses.registration',
    )
    expect(screen.getByTestId('tournament-starts-at')).toHaveTextContent(
      'weekDayShort 2019-11-22T18:00:00.000Z 19:00',
    )
  })

  it('should show when it starts in the time zone of the LAN party', () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'

    renderCard()

    expect(screen.getByTestId('tournament-starts-at')).toHaveTextContent(
      'weekDayShort 2019-11-22T18:00:00.000Z 13:00',
    )
  })

  it('should show the teams of a tournament with a limit as count and limit', () => {
    renderCard()

    expect(screen.getByTestId('tournament-teams')).toHaveTextContent(
      'pages.tournaments.teamCountMax {"n":8,"max":16}',
    )
  })

  it('should show only the count of a tournament without a limit', () => {
    renderCard({ maxTeams: null, teamCount: 3 })

    expect(screen.getByTestId('tournament-teams')).toHaveTextContent(
      'pages.tournaments.teamCount {"n":3}',
    )
    expect(screen.getByTestId('tournament-teams')).not.toHaveTextContent(
      'teamCountMax',
    )
  })

  it.each([1, 5])(
    'should show the team size %i of a match of two teams as one against the other',
    (teamSize) => {
      renderCard({ teamSize })

      expect(screen.getByTestId('tournament-team-size')).toHaveTextContent(
        `pages.tournaments.teamSize {"size":${teamSize}}`,
      )
    },
  )

  it.each([
    ['everyone in one match', null],
    ['heats of three', 3],
  ])('should call players who play alone in %s solo', (_name, matchSize) => {
    renderCard({ mode: TournamentMode.FFA_SCORE, teamSize: 1, matchSize })

    expect(screen.getByTestId('tournament-team-size')).toHaveTextContent(
      'pages.tournaments.solo',
    )
  })

  it('should count the players of a team in a match of more than two teams', () => {
    renderCard({ teamSize: 3, matchSize: 4 })

    expect(screen.getByTestId('tournament-team-size')).toHaveTextContent(
      'pages.tournaments.perTeam {"size":3}',
    )
  })

  it.each(Object.values(TournamentStatus))(
    'should show the status %s',
    (status) => {
      renderCard({ status })

      expect(screen.getByTestId('tournament-status')).toHaveTextContent(
        `pages.tournaments.statuses.${status}`,
      )
    },
  )

  describe('game', () => {
    it('should show the name and the box art of the game', async () => {
      // VImg only starts loading once it is scrolled into view
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          unobserve = vi.fn()
          disconnect = vi.fn()
          takeRecords = vi.fn(() => [])
          constructor(
            private callback: (
              entries: Partial<IntersectionObserverEntry>[],
            ) => void,
          ) {}
          observe(target: Element) {
            this.callback([{ isIntersecting: true, target }])
          }
        },
      )
      renderCard()

      expect(screen.getByTestId('tournament-game')).toHaveTextContent(
        'Counter-Strike 2',
      )
      const cover = screen.getByTestId('tournament-cover')
      await waitFor(() => {
        expect(cover.querySelector('img')).toHaveAttribute(
          'src',
          'http://localhost:3000/public/images/eti/cs2.webp',
        )
      })
    })

    it('should show the name without box art for a game that eti does not know', () => {
      renderCard({ gameEtiId: null })

      expect(screen.getByTestId('tournament-game')).toHaveTextContent(
        'Counter-Strike 2',
      )
      expect(screen.queryByTestId('tournament-cover')).not.toBeInTheDocument()
    })

    it('should leave out the game of a tournament without one', () => {
      renderCard({ gameName: null, gameEtiId: null })

      expect(screen.queryByTestId('tournament-game')).not.toBeInTheDocument()
      expect(screen.queryByTestId('tournament-cover')).not.toBeInTheDocument()
    })
  })
})
