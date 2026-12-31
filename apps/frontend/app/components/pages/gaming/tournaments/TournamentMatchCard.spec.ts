// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TournamentDetailsMatch } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import { TournamentMatchStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  createMatch,
  createMatchTeam,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentMatchCard from './TournamentMatchCard.vue'

const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

const teams = [1, 2, 3, 4].map((id) => createTeam(id))

type Props = InstanceType<typeof TournamentMatchCard>['$props']

const renderCard = (
  match: TournamentDetailsMatch,
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentMatchCard, {
    props: { match, teams, advanceCount: 1, ownTeamId: null, ...props },
  })

const rows = () => screen.getAllByTestId('tournament-match-team')

// The 1v1 match of the teams 1 and 2 that team 1 won 2:1
const doneMatch = (overrides: Partial<TournamentDetailsMatch> = {}) =>
  createMatch(10, {
    status: DONE,
    nextMatchId: 20,
    nextSlot: 0,
    teams: [
      createMatchTeam(1, 0, { score: 2, rank: 1 }),
      createMatchTeam(2, 1, { score: 1, rank: 2 }),
    ],
    ...overrides,
  })

describe('TournamentMatchCard', () => {
  describe('the rows', () => {
    it('should show the name of each team in the row of its slot', () => {
      renderCard(
        createMatch(10, {
          status: READY,
          teams: [createMatchTeam(2, 1), createMatchTeam(1, 0)],
        }),
      )

      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 2'),
      ])
    })

    it('should show a dash for a slot that waits for its team', () => {
      renderCard(
        createMatch(10, { status: PENDING, teams: [createMatchTeam(1, 1)] }),
      )

      const [first, second] = rows()
      expect(first).toHaveTextContent('—')
      expect(first).not.toHaveTextContent('pages.tournaments.match.bye')
      expect(second).toHaveTextContent('Team 1')
    })

    it('should show two dashes for a match without any team', () => {
      renderCard(createMatch(10))

      expect(rows().map((row) => row.textContent.trim())).toEqual(['—', '—'])
    })

    it('should show the bye where a bye has no team', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          isBye: true,
          nextMatchId: 20,
          teams: [createMatchTeam(3, 0, { rank: 1 })],
        }),
      )

      const [first, second] = rows()
      expect(first).toHaveTextContent('Team 3')
      expect(second).toHaveTextContent('pages.tournaments.match.bye')
      expect(second).not.toHaveTextContent('—')
    })

    it('should give a match of four teams four rows', () => {
      renderCard(
        createMatch(10, {
          status: READY,
          teams: [0, 1, 2, 3].map((slot) => createMatchTeam(slot + 1, slot)),
        }),
        { matchSize: 4 },
      )

      expect(rows()).toHaveLength(4)
      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 2'),
        expect.stringContaining('Team 3'),
        expect.stringContaining('Team 4'),
      ])
    })

    it('should fill the rows of a pending four team match with dashes', () => {
      renderCard(createMatch(10), { matchSize: 4 })

      expect(rows()).toHaveLength(4)
    })

    it('should show more rows than the match size when a slot is beyond it', () => {
      renderCard(
        createMatch(10, {
          status: READY,
          teams: [createMatchTeam(1, 0), createMatchTeam(2, 2)],
        }),
      )

      expect(rows()).toHaveLength(3)
      expect(rows()[1]).toHaveTextContent('—')
      expect(rows()[2]).toHaveTextContent('Team 2')
    })
  })

  describe('a team that is not in the list', () => {
    it('should name it unknown instead of showing it as a free slot', () => {
      renderCard(
        doneMatch({
          teams: [
            createMatchTeam(99, 0, { score: 2, rank: 1 }),
            createMatchTeam(2, 1, { score: 1, rank: 2 }),
          ],
        }),
        { ownTeamId: 99 },
      )

      const [unknown, known] = rows()
      expect(unknown).toHaveTextContent('pages.tournaments.match.unknownTeam')
      expect(unknown).not.toHaveTextContent('—')
      expect(unknown).not.toHaveClass('match-card__team--empty')
      expect(unknown.querySelector('[title]')).toBeNull()
      // it still is a team of the match, with its result
      expect(unknown).toHaveClass('match-card__team--winner')
      expect(unknown).toHaveClass('match-card__team--own')
      expect(
        within(unknown).getByTestId('tournament-match-score'),
      ).toHaveTextContent('2')
      expect(known).not.toHaveTextContent('pages.tournaments.match.unknownTeam')
    })

    it('should still show a free slot as a dash', () => {
      renderCard(
        createMatch(10, { status: PENDING, teams: [createMatchTeam(99, 1)] }),
      )

      const [free, unknown] = rows()
      expect(free).toHaveTextContent('—')
      expect(free).toHaveClass('match-card__team--empty')
      expect(unknown).not.toHaveTextContent('—')
    })
  })

  describe('score and rank', () => {
    it('should show the score of a team, also when it has a rank', () => {
      renderCard(doneMatch())

      expect(
        rows().map((row) =>
          within(row).getByTestId('tournament-match-score').textContent.trim(),
        ),
      ).toEqual(['2', '1'])
    })

    it('should show the rank as a place where there is no score, the best place first once the match is done', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          nextMatchId: 20,
          teams: [
            createMatchTeam(1, 0, { rank: 2 }),
            createMatchTeam(2, 1, { rank: 1 }),
            createMatchTeam(3, 2, { rank: 3 }),
            createMatchTeam(4, 3, { rank: 4 }),
          ],
        }),
        { matchSize: 4 },
      )

      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 2'),
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 3'),
        expect.stringContaining('Team 4'),
      ])
      expect(
        rows().map((row) =>
          within(row).getByTestId('tournament-match-score').textContent.trim(),
        ),
      ).toEqual(['1.', '2.', '3.', '4.'])
    })

    it('should list the teams that share a place of a done match by their slots', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          nextMatchId: 20,
          teams: [
            createMatchTeam(1, 0, { rank: 3 }),
            createMatchTeam(2, 1, { rank: 1 }),
            createMatchTeam(3, 2, { rank: 1 }),
            createMatchTeam(4, 3, { rank: 3 }),
          ],
        }),
        { matchSize: 4 },
      )

      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 2'),
        expect.stringContaining('Team 3'),
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 4'),
      ])
    })

    it('should keep the slots of a done match of two, also when the loser is in the first one', () => {
      renderCard(
        doneMatch({
          teams: [
            createMatchTeam(1, 0, { score: 0, rank: 2 }),
            createMatchTeam(2, 1, { score: 3, rank: 1 }),
          ],
        }),
      )

      expect(rows().map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 2'),
      ])
      expect(rows()[1]).toHaveClass('match-card__team--winner')
    })

    it.each([REPORTED, DISPUTED])(
      'should keep the teams of a %s match in their slots, where the matches that feed it put them',
      (status) => {
        renderCard(
          createMatch(10, {
            status,
            nextMatchId: 20,
            teams: [
              createMatchTeam(1, 0, { rank: 2 }),
              createMatchTeam(2, 1, { rank: 1 }),
              createMatchTeam(3, 2, { rank: 3 }),
            ],
          }),
          { matchSize: 3 },
        )

        expect(rows().map((row) => row.textContent)).toEqual([
          expect.stringContaining('Team 1'),
          expect.stringContaining('Team 2'),
          expect.stringContaining('Team 3'),
        ])
      },
    )

    it('should keep the slots of a bye, which has no result', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          isBye: true,
          nextMatchId: 20,
          teams: [createMatchTeam(3, 1, { rank: 1 })],
        }),
      )

      expect(rows().map((row) => row.textContent.trim())).toEqual([
        'pages.tournaments.match.bye',
        expect.stringContaining('Team 3'),
      ])
    })

    it('should show a score of zero', () => {
      renderCard(
        doneMatch({
          teams: [
            createMatchTeam(1, 0, { score: 0, rank: 2 }),
            createMatchTeam(2, 1, { score: 3, rank: 1 }),
          ],
        }),
      )

      expect(rows()[0]).toHaveTextContent('Team 1')
      expect(
        within(rows()[0]).getByTestId('tournament-match-score').textContent,
      ).toBe('0')
    })

    it('should show no place for the team of a bye', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          isBye: true,
          nextMatchId: 20,
          teams: [createMatchTeam(3, 0, { rank: 1 })],
        }),
      )

      expect(
        screen.queryByTestId('tournament-match-score'),
      ).not.toBeInTheDocument()
    })

    it('should show nothing before there is a result', () => {
      renderCard(
        createMatch(10, {
          status: READY,
          teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
        }),
      )

      rows().forEach((row) => {
        expect(
          within(row).queryByTestId('tournament-match-score'),
        ).not.toBeInTheDocument()
      })
    })
  })

  describe('the teams that move on', () => {
    it('should mark the winner of a finished match', () => {
      renderCard(doneMatch())

      const [winner, loser] = rows()
      expect(winner).toHaveClass('match-card__team--winner')
      expect(winner).toHaveTextContent('pages.tournaments.match.winner')
      expect(loser).not.toHaveClass('match-card__team--winner')
      expect(loser).not.toHaveTextContent('pages.tournaments.match.winner')
    })

    it('should mark every team up to the advance count', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          nextMatchId: 20,
          teams: [
            createMatchTeam(1, 0, { rank: 3 }),
            createMatchTeam(2, 1, { rank: 1 }),
            createMatchTeam(3, 2, { rank: 4 }),
            createMatchTeam(4, 3, { rank: 2 }),
          ],
        }),
        { matchSize: 4, advanceCount: 2 },
      )

      // listed by place: team 2, team 4, team 1, team 3
      expect(
        rows().map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, true, false, false])
      expect(rows()[1]).toHaveTextContent('Team 4')
    })

    it('should mark only the first place in a match without a next match', () => {
      renderCard(doneMatch({ nextMatchId: null, nextSlot: null }), {
        advanceCount: 2,
      })

      const [winner, loser] = rows()
      expect(winner).toHaveClass('match-card__team--winner')
      expect(loser).not.toHaveClass('match-card__team--winner')
    })

    it('should mark nobody in a drawn match', () => {
      renderCard(
        doneMatch({
          teams: [
            createMatchTeam(1, 0, { score: 1, rank: 1 }),
            createMatchTeam(2, 1, { score: 1, rank: 1 }),
          ],
        }),
      )

      rows().forEach((row) => {
        expect(row).not.toHaveClass('match-card__team--winner')
        expect(row).not.toHaveTextContent('pages.tournaments.match.winner')
      })
    })

    it('should mark every team that shares the first place with others of a match that has more teams', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          nextMatchId: 20,
          teams: [
            createMatchTeam(1, 0, { rank: 1 }),
            createMatchTeam(2, 1, { rank: 1 }),
            createMatchTeam(3, 2, { rank: 3 }),
            createMatchTeam(4, 3, { rank: 4 }),
          ],
        }),
        { matchSize: 4 },
      )

      expect(
        rows().map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, true, false, false])
    })

    it('should mark nobody when all teams of a match with more than two share the first place', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          nextMatchId: 20,
          teams: [1, 2, 3].map((teamId, slot) =>
            createMatchTeam(teamId, slot, { rank: 1 }),
          ),
        }),
        { matchSize: 3 },
      )

      rows().forEach((row) => {
        expect(row).not.toHaveClass('match-card__team--winner')
      })
    })

    it('should mark the team of a bye', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          isBye: true,
          nextMatchId: 20,
          teams: [createMatchTeam(3, 0, { rank: 1 })],
        }),
      )

      expect(rows()[0]).toHaveClass('match-card__team--winner')
      expect(rows()[1]).not.toHaveClass('match-card__team--winner')
    })

    it('should draw a bye smaller than a match', () => {
      renderCard(
        createMatch(10, {
          status: DONE,
          isBye: true,
          nextMatchId: 20,
          teams: [createMatchTeam(3, 0, { rank: 1 })],
        }),
      )

      expect(screen.getByTestId('tournament-match')).toHaveClass(
        'match-card--bye',
      )
    })

    it('should not draw a match smaller', () => {
      renderCard(doneMatch())

      expect(screen.getByTestId('tournament-match')).not.toHaveClass(
        'match-card--bye',
      )
    })

    it.each([PENDING, READY, REPORTED, DISPUTED])(
      'should mark nobody in a %s match',
      (status) => {
        renderCard(doneMatch({ status }))

        rows().forEach((row) => {
          expect(row).not.toHaveClass('match-card__team--winner')
        })
      },
    )

    it('should mark nobody who has no rank', () => {
      renderCard(
        doneMatch({
          teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
        }),
      )

      rows().forEach((row) => {
        expect(row).not.toHaveClass('match-card__team--winner')
      })
    })
  })

  describe('the own team', () => {
    it('should highlight the row of the own team', () => {
      renderCard(doneMatch(), { ownTeamId: 2 })

      const [first, second] = rows()
      expect(first).not.toHaveClass('match-card__team--own')
      expect(second).toHaveClass('match-card__team--own')
    })

    it('should name the own team for a screen reader', () => {
      renderCard(doneMatch(), { ownTeamId: 2 })

      const [first, second] = rows()
      expect(
        within(first).queryByTestId('tournament-match-own'),
      ).not.toBeInTheDocument()
      const own = within(second).getByTestId('tournament-match-own')
      expect(own).toHaveClass('d-sr-only')
      expect(own).toHaveTextContent('pages.tournaments.teams.ownTeam')
      expect(screen.getByRole('button')).toHaveAccessibleName(
        expect.stringContaining('pages.tournaments.teams.ownTeam') as string,
      )
    })

    it('should highlight nobody without an own team', () => {
      renderCard(doneMatch(), { ownTeamId: null })

      rows().forEach((row) => {
        expect(row).not.toHaveClass('match-card__team--own')
      })
    })

    it('should highlight nobody when the own team is in another match', () => {
      renderCard(doneMatch(), { ownTeamId: 3 })

      rows().forEach((row) => {
        expect(row).not.toHaveClass('match-card__team--own')
      })
    })
  })

  describe('the status and the server', () => {
    it.each([READY, REPORTED, DISPUTED])(
      'should show a chip for a %s match',
      (status) => {
        renderCard(doneMatch({ status }))

        expect(screen.getByTestId('tournament-match-status')).toHaveTextContent(
          `pages.tournaments.matchStatuses.${status}`,
        )
      },
    )

    it.each([
      [READY, 'text-success'],
      [REPORTED, 'text-warning'],
      [DISPUTED, 'text-error'],
    ])('should color the chip of a %s match', (status, color) => {
      renderCard(doneMatch({ status }))

      expect(screen.getByTestId('tournament-match-status')).toHaveClass(color)
    })

    it.each([PENDING, DONE])('should show no chip for a %s match', (status) => {
      renderCard(doneMatch({ status }))

      expect(
        screen.queryByTestId('tournament-match-status'),
      ).not.toBeInTheDocument()
    })

    it('should show the address of the server', () => {
      renderCard(
        doneMatch({
          status: READY,
          server: { id: 3, address: '10.0.0.5:27015' },
        }),
      )

      expect(screen.getByTestId('tournament-match-server')).toHaveTextContent(
        '10.0.0.5:27015',
      )
    })

    it('should show no server line without a server', () => {
      renderCard(doneMatch({ status: READY }))

      expect(
        screen.queryByTestId('tournament-match-server'),
      ).not.toBeInTheDocument()
    })
  })

  describe('the click', () => {
    it('should be a button', () => {
      renderCard(doneMatch())

      expect(screen.getByTestId('tournament-match').tagName).toBe('BUTTON')
      expect(screen.getByTestId('tournament-match')).toHaveAttribute(
        'type',
        'button',
      )
    })

    it('should emit select with the match on a click', async () => {
      const user = userEvent.setup()
      const match = doneMatch()
      const view = renderCard(match)

      await user.click(screen.getByTestId('tournament-match'))

      expect(view.emitted('select')).toEqual([[match]])
    })

    it('should emit select when the keyboard activates it', async () => {
      const user = userEvent.setup()
      const match = doneMatch()
      const view = renderCard(match)

      await user.tab()
      expect(screen.getByTestId('tournament-match')).toHaveFocus()
      await user.keyboard('{Enter}')

      expect(view.emitted('select')).toEqual([[match]])
    })
  })
})
