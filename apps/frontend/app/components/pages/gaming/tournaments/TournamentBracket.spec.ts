// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { fireEvent, screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { TournamentDetailsMatch } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createMatch,
  createMatchTeam,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentBracket from './TournamentBracket.vue'

const { PENDING, READY, DONE } = TournamentMatchStatus

const teams = Array.from({ length: 16 }, (_, index) => createTeam(index + 1))

type Props = InstanceType<typeof TournamentBracket>['$props']

const renderBracket = (
  matches: TournamentDetailsMatch[],
  props: Partial<Props> = {},
) =>
  renderComponent(TournamentBracket, {
    props: { matches, teams, advanceCount: 1, ownTeamId: null, ...props },
    global: {
      mocks: { $t: translateWithParams },
    },
  })

// The matches of a single elimination bracket of 2 ** rounds teams: the ids count up round by round and two matches
// feed the one at floor(position / 2). The teams 1, 2, ... fill the first round row by row.
const eliminationMatches = (
  rounds: number,
  overrides: Partial<TournamentDetailsMatch> = {},
) => {
  const matchCount = (round: number) => 2 ** (rounds - round)
  const firstId = (round: number) =>
    Array.from({ length: round - 1 }, (_, index) =>
      matchCount(index + 1),
    ).reduce((sum, count) => sum + count, 1)

  return Array.from({ length: rounds }, (_, index) => index + 1).flatMap(
    (round) =>
      Array.from({ length: matchCount(round) }, (_, position) => {
        const isFinal = round === rounds
        return createMatch(firstId(round) + position, {
          round,
          position,
          nextMatchId: isFinal
            ? null
            : firstId(round + 1) + Math.floor(position / 2),
          nextSlot: isFinal ? null : position % 2,
          teams:
            round === 1
              ? [
                  createMatchTeam(position * 2 + 1, 0),
                  createMatchTeam(position * 2 + 2, 1),
                ]
              : [],
          ...overrides,
        })
      }),
  )
}

const columns = () => screen.getAllByTestId('tournament-bracket-round')
const labels = () =>
  screen
    .getAllByTestId('tournament-bracket-round-label')
    .map((label) => label.textContent.trim())
const slotsOf = (column: HTMLElement) =>
  within(column).getAllByTestId('tournament-bracket-slot')
const cardsOf = (column: HTMLElement) =>
  within(column).queryAllByTestId('tournament-match')

// What a slot draws around its card: the line in from the matches that feed it, the line out to its next match and the
// part it adds to the vertical line that joins the matches feeding the same next match
const connectorsOf = (slot: HTMLElement) => ({
  in: within(slot).queryAllByTestId('tournament-bracket-in').length > 0,
  out: within(slot).queryAllByTestId('tournament-bracket-out').length > 0,
  join:
    ['first', 'middle', 'last'].find((part) =>
      within(slot)
        .queryAllByTestId('tournament-bracket-join')
        .some((join) =>
          join.classList.contains(`tournament-bracket__join--${part}`),
        ),
    ) ?? null,
})
const connectorsOfColumn = (column: HTMLElement) =>
  slotsOf(column).map(connectorsOf)

describe('TournamentBracket', () => {
  describe('the columns', () => {
    it('should draw a column per round with a card per match', () => {
      renderBracket(eliminationMatches(3))

      expect(columns()).toHaveLength(3)
      expect(columns().map((column) => cardsOf(column).length)).toEqual([
        4, 2, 1,
      ])
      expect(screen.getAllByTestId('tournament-match')).toHaveLength(7)
    })

    it('should call the last three rounds final, semi-final and quarter-final', () => {
      renderBracket(eliminationMatches(3))

      expect(labels()).toEqual([
        'pages.tournaments.stages.quarterFinal',
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.final',
      ])
    })

    it('should number the rounds before the quarter-final', () => {
      renderBracket(eliminationMatches(4))

      expect(labels()).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.quarterFinal',
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.final',
      ])
    })

    it('should number the rounds of a losers bracket, whose heading names the bracket', () => {
      renderBracket(
        eliminationMatches(2).map((match) => ({
          ...match,
          stage: TournamentMatchStage.LOSERS,
        })),
        { hasGrandFinal: true },
      )

      expect(labels()).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.round {"n":2}',
      ])
    })

    it('should call the last round the winners final when a grand final follows the bracket', () => {
      renderBracket(eliminationMatches(3), { hasGrandFinal: true })

      expect(labels()).toEqual([
        'pages.tournaments.stages.quarterFinal',
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.winnersFinal',
      ])
    })

    it('should number the rounds of a placement bracket and leave the places to the title', () => {
      renderBracket(
        eliminationMatches(2).map((match) => ({
          ...match,
          stage: TournamentMatchStage.PLACEMENT,
          group: 5,
        })),
        { title: 'Places 5-8' },
      )

      expect(labels()).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.round {"n":2}',
      ])
      expect(screen.getByTestId('tournament-bracket-title')).toHaveTextContent(
        'Places 5-8',
      )
    })

    it('should draw a single match as one column', () => {
      renderBracket([
        createMatch(1, {
          stage: TournamentMatchStage.GRAND_FINAL,
          teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
        }),
      ])

      expect(columns()).toHaveLength(1)
      expect(labels()).toEqual(['pages.tournaments.stages.grandFinal'])
      expect(screen.getAllByTestId('tournament-match')).toHaveLength(1)
    })

    it('should name a third place match', () => {
      renderBracket([
        createMatch(1, { stage: TournamentMatchStage.THIRD_PLACE }),
      ])

      expect(labels()).toEqual(['pages.tournaments.stages.thirdPlace'])
    })

    it('should order the columns by round and the matches by position', () => {
      const matches = eliminationMatches(2).map((match) => ({
        ...match,
        teams: [],
      }))
      // the final first, the matches of the first round the wrong way round
      const [first, second, final] = matches
      renderBracket([final, second, first])

      expect(labels()).toEqual([
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.final',
      ])
      expect(
        columns().map((column) =>
          within(column)
            .getAllByTestId('tournament-bracket-slot')
            .map((slot) => slot.dataset.matchId),
        ),
      ).toEqual([['1', '2'], ['3']])
    })

    it('should make the headings of the columns h3 when there is no title', () => {
      renderBracket(eliminationMatches(2))

      screen
        .getAllByTestId('tournament-bracket-round-label')
        .forEach((label) => {
          expect(label.tagName).toBe('H3')
        })
    })

    it('should make the headings of the columns h4 under the h3 of a title', () => {
      renderBracket(eliminationMatches(2), { title: 'Places 5-8' })

      expect(screen.getByTestId('tournament-bracket-title').tagName).toBe('H3')
      screen
        .getAllByTestId('tournament-bracket-round-label')
        .forEach((label) => {
          expect(label.tagName).toBe('H4')
        })
    })

    it('should leave out the headings of the columns when told to, keeping the columns', () => {
      renderBracket(eliminationMatches(2), { showRoundLabels: false })

      expect(
        screen.queryAllByTestId('tournament-bracket-round-label'),
      ).toHaveLength(0)
      expect(columns()).toHaveLength(2)
      expect(screen.getAllByTestId('tournament-match')).toHaveLength(3)
    })

    it('should leave out the headings of the columns under a title as well', () => {
      renderBracket(eliminationMatches(2), {
        title: 'Places 5-8',
        showRoundLabels: false,
      })

      expect(screen.getByTestId('tournament-bracket-title')).toBeInTheDocument()
      expect(
        screen.queryAllByTestId('tournament-bracket-round-label'),
      ).toHaveLength(0)
    })

    it('should show the headings of the columns by default', () => {
      renderBracket(eliminationMatches(2))

      expect(labels()).toHaveLength(2)
    })

    it('should show no title unless there is one', () => {
      renderBracket(eliminationMatches(2))

      expect(
        screen.queryByTestId('tournament-bracket-title'),
      ).not.toBeInTheDocument()
    })

    it('should draw nothing for no matches', () => {
      renderBracket([])

      expect(screen.queryAllByTestId('tournament-bracket-round')).toHaveLength(
        0,
      )
    })

    it('should scroll in a container of its own', () => {
      renderBracket(eliminationMatches(2))

      expect(screen.getByTestId('tournament-bracket-scroll')).toContainElement(
        columns()[0],
      )
    })
  })

  describe('the cards', () => {
    it('should put the teams, the scores and the status into the cards', () => {
      renderBracket(
        eliminationMatches(2).map((match) =>
          match.round === 1
            ? {
                ...match,
                status: DONE,
                teams: match.teams.map((team, index) => ({
                  ...team,
                  score: index === 0 ? 3 : 1,
                  rank: index + 1,
                })),
              }
            : { ...match, status: READY },
        ),
      )

      const [firstRound, final] = columns()
      const firstCard = cardsOf(firstRound)[0]
      expect(firstCard).toHaveTextContent('Team 1')
      expect(firstCard).toHaveTextContent('Team 2')
      expect(
        within(firstCard).getAllByTestId('tournament-match-score'),
      ).toHaveLength(2)
      expect(
        within(cardsOf(final)[0]).getByTestId('tournament-match-status'),
      ).toHaveTextContent('pages.tournaments.matchStatuses.ready')
    })

    it('should draw the cards with two rows unless the match size says otherwise', () => {
      renderBracket(eliminationMatches(2))

      screen.getAllByTestId('tournament-match').forEach((card) => {
        expect(
          within(card).getAllByTestId('tournament-match-team'),
        ).toHaveLength(2)
      })
    })

    it('should pass the match size on to the cards', () => {
      renderBracket(
        [
          createMatch(1, {
            round: 1,
            position: 0,
            nextMatchId: 2,
            teams: [0, 1, 2, 3].map((slot) => createMatchTeam(slot + 1, slot)),
          }),
          createMatch(2, { round: 2, position: 0 }),
        ],
        { matchSize: 4 },
      )

      screen.getAllByTestId('tournament-match').forEach((card) => {
        expect(
          within(card).getAllByTestId('tournament-match-team'),
        ).toHaveLength(4)
      })
    })

    it('should pass the own team and the advance count on to the cards', () => {
      renderBracket(
        eliminationMatches(1).map((match) => ({
          ...match,
          status: DONE,
          nextMatchId: 99,
          teams: [
            createMatchTeam(1, 0, { rank: 2 }),
            createMatchTeam(2, 1, { rank: 1 }),
            createMatchTeam(3, 2, { rank: 3 }),
          ],
        })),
        { ownTeamId: 3, advanceCount: 2, matchSize: 3 },
      )

      const rows = screen.getAllByTestId('tournament-match-team')
      expect(
        rows.map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, true, false])
      expect(
        rows.map((row) => row.classList.contains('match-card__team--own')),
      ).toEqual([false, false, true])
    })

    it('should emit select with the match of the card that was clicked', async () => {
      const user = userEvent.setup()
      const matches = eliminationMatches(2)
      const view = renderBracket(matches)

      await user.click(cardsOf(columns()[1])[0])
      await user.click(cardsOf(columns()[0])[1])

      expect(view.emitted('select')).toEqual([[matches[2]], [matches[1]]])
    })
  })

  describe('on a screen narrower than the bracket', () => {
    // jsdom has no layout: every column is 252 px wide, the scroll container shows 300 px of them
    const columnWidth = 252
    const scrollPositions = new WeakMap<Element, number>()
    const isScroll = (element: Element) =>
      element.getAttribute('data-testid') === 'tournament-bracket-scroll'
    const isSlot = (element: Element) =>
      element.getAttribute('data-testid') === 'tournament-bracket-slot'
    const columnIndexOf = (element: Element) => {
      const column = element.closest('[data-testid="tournament-bracket-round"]')
      return columns().findIndex((candidate) => candidate === column)
    }
    const layout = { visibleWidth: 300 }

    beforeEach(() => {
      layout.visibleWidth = 300
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
        function (this: HTMLElement) {
          return isScroll(this) ? layout.visibleWidth : 0
        },
      )
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(
        function (this: Element) {
          return isScroll(this) ? columns().length * columnWidth : 0
        },
      )
      vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(
        function (this: HTMLElement) {
          return isSlot(this) ? columnIndexOf(this) * columnWidth : 0
        },
      )
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
        function (this: HTMLElement) {
          return isSlot(this) ? columnWidth : 0
        },
      )
      vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(
        function (this: Element) {
          return scrollPositions.get(this) ?? 0
        },
      )
      vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation(
        function (this: Element, value: number) {
          scrollPositions.set(this, value)
        },
      )
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    const scroll = () => screen.getByTestId('tournament-bracket-scroll')

    // Team 1 won its first two rounds and plays the final
    const ownFinal = () =>
      eliminationMatches(3).map((match) => {
        if (match.round === 1) {
          return { ...match, status: DONE }
        }
        if (match.id === 5) {
          return {
            ...match,
            status: DONE,
            teams: [createMatchTeam(1, 0, { rank: 1 }), createMatchTeam(3, 1)],
          }
        }
        if (match.id === 7) {
          return {
            ...match,
            status: READY,
            teams: [createMatchTeam(1, 0), createMatchTeam(5, 1)],
          }
        }
        return match
      })

    it('should fade the cut end and not the start', async () => {
      renderBracket(eliminationMatches(3))
      await nextTick()

      expect(scroll()).toHaveClass('tournament-bracket__scroll--cut-end')
      expect(scroll()).not.toHaveClass('tournament-bracket__scroll--cut-start')
      expect(scroll().scrollLeft).toBe(0)
    })

    it('should fade the start once scrolled and the end no more at the end', async () => {
      renderBracket(eliminationMatches(3))

      scroll().scrollLeft = 3 * columnWidth - layout.visibleWidth
      await fireEvent.scroll(scroll())

      expect(scroll()).toHaveClass('tournament-bracket__scroll--cut-start')
      expect(scroll()).not.toHaveClass('tournament-bracket__scroll--cut-end')
    })

    it('should not fade a bracket that fits', async () => {
      layout.visibleWidth = 3 * columnWidth

      renderBracket(eliminationMatches(3))
      await nextTick()

      expect(scroll()).not.toHaveClass('tournament-bracket__scroll--cut-start')
      expect(scroll()).not.toHaveClass('tournament-bracket__scroll--cut-end')
    })

    it('should start at the open match of the own team', async () => {
      renderBracket(ownFinal(), { ownTeamId: 1 })
      await nextTick()

      expect(scroll().scrollLeft).toBe(2 * columnWidth)
      expect(scroll()).toHaveClass('tournament-bracket__scroll--cut-start')
    })

    it('should start at the last match of a team that is out', () => {
      renderBracket(ownFinal(), { ownTeamId: 3 })

      expect(scroll().scrollLeft).toBe(columnWidth)
    })

    it('should not scroll to an own match that is in view', () => {
      renderBracket(ownFinal(), { ownTeamId: 2 })

      expect(scroll().scrollLeft).toBe(0)
    })

    it('should not scroll without an own team', () => {
      renderBracket(ownFinal(), { ownTeamId: null })

      expect(scroll().scrollLeft).toBe(0)
    })
  })

  describe('the lines', () => {
    it('should join the two matches that feed a match and lead into it', () => {
      renderBracket(eliminationMatches(3))

      const [quarterFinals, semiFinals, final] = columns()
      expect(connectorsOfColumn(quarterFinals)).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(semiFinals)).toEqual([
        { in: true, out: true, join: 'first' },
        { in: true, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(final)).toEqual([
        { in: true, out: false, join: null },
      ])
    })

    it('should draw the same lines whatever order the matches come in', () => {
      const matches = eliminationMatches(3)
      // the rounds mixed up, and the matches of each round too
      renderBracket([5, 2, 6, 0, 3, 4, 1].map((index) => matches[index]))

      const [quarterFinals, semiFinals, final] = columns()
      expect(
        columns().map((column) =>
          slotsOf(column).map((slot) => slot.dataset.matchId),
        ),
      ).toEqual([['1', '2', '3', '4'], ['5', '6'], ['7']])
      expect(connectorsOfColumn(quarterFinals)).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(semiFinals)).toEqual([
        { in: true, out: true, join: 'first' },
        { in: true, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(final)).toEqual([
        { in: true, out: false, join: null },
      ])
    })

    it('should join the first round of five teams, with its three byes, two by two', () => {
      // eight seats for five teams: the teams 1, 2 and 3 are on a bye, 4 and 5 play, and the byes have moved on already
      const bye = (id: number, position: number, teamId: number) =>
        createMatch(id, {
          round: 1,
          position,
          isBye: true,
          status: DONE,
          nextMatchId: 5 + Math.floor(position / 2),
          nextSlot: position % 2,
          teams: [createMatchTeam(teamId, 0, { rank: 1 })],
        })
      renderBracket([
        bye(1, 0, 1),
        createMatch(2, {
          round: 1,
          position: 1,
          status: READY,
          nextMatchId: 5,
          nextSlot: 1,
          teams: [createMatchTeam(4, 0), createMatchTeam(5, 1)],
        }),
        bye(3, 2, 2),
        bye(4, 3, 3),
        createMatch(5, {
          round: 2,
          position: 0,
          nextMatchId: 7,
          nextSlot: 0,
          teams: [createMatchTeam(1, 0)],
        }),
        createMatch(6, {
          round: 2,
          position: 1,
          status: READY,
          nextMatchId: 7,
          nextSlot: 1,
          teams: [createMatchTeam(2, 0), createMatchTeam(3, 1)],
        }),
        createMatch(7, { round: 3, position: 0 }),
      ])

      const [firstRound, semiFinals, final] = columns()
      expect(
        cardsOf(firstRound).map((card) =>
          card.classList.contains('match-card--bye'),
        ),
      ).toEqual([true, false, true, true])
      expect(connectorsOfColumn(firstRound)).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(semiFinals)).toEqual([
        { in: true, out: true, join: 'first' },
        { in: true, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(final)).toEqual([
        { in: true, out: false, join: null },
      ])
    })

    it('should join the two matches of four that fill the four slots of the final', () => {
      // two matches of four teams, the best two of each move on: the final gets the teams of the first match in its
      // slots 0 and 1, the ones of the second in 2 and 3
      const firstRound = (id: number, firstTeam: number, nextSlot: number) =>
        createMatch(id, {
          round: 1,
          position: id - 1,
          status: DONE,
          nextMatchId: 3,
          nextSlot,
          teams: [0, 1, 2, 3].map((slot) =>
            createMatchTeam(firstTeam + slot, slot, { rank: slot + 1 }),
          ),
        })
      renderBracket(
        [
          firstRound(1, 1, 0),
          firstRound(2, 5, 2),
          createMatch(3, {
            round: 2,
            position: 0,
            status: READY,
            teams: [
              createMatchTeam(1, 0),
              createMatchTeam(2, 1),
              createMatchTeam(5, 2),
              createMatchTeam(6, 3),
            ],
          }),
        ],
        { matchSize: 4, advanceCount: 2 },
      )

      const [firstColumn, finalColumn] = columns()
      expect(connectorsOfColumn(firstColumn)).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(finalColumn)).toEqual([
        { in: true, out: false, join: null },
      ])
      const [finalCard] = cardsOf(finalColumn)
      const finalRows = within(finalCard).getAllByTestId(
        'tournament-match-team',
      )
      expect(finalRows.map((row) => row.textContent)).toEqual([
        expect.stringContaining('Team 1'),
        expect.stringContaining('Team 2'),
        expect.stringContaining('Team 5'),
        expect.stringContaining('Team 6'),
      ])
      // the first round's cards have four rows as well, and the two best of each move on
      cardsOf(firstColumn).forEach((card) => {
        const rows = within(card).getAllByTestId('tournament-match-team')
        expect(
          rows.map((row) => row.classList.contains('match-card__team--winner')),
        ).toEqual([true, true, false, false])
      })
    })

    it('should join all matches that feed the same match', () => {
      // four matches feed one
      renderBracket([
        ...[0, 1, 2, 3].map((position) =>
          createMatch(position + 1, { round: 1, position, nextMatchId: 5 }),
        ),
        createMatch(5, { round: 2, position: 0 }),
      ])

      expect(connectorsOfColumn(columns()[0]).map(({ join }) => join)).toEqual([
        'first',
        'middle',
        'middle',
        'last',
      ])
    })

    it('should draw a straight line for a match that is the only one to feed its next match', () => {
      // like a losers bracket: the first round's winners meet teams from elsewhere in the second round
      renderBracket([
        createMatch(1, { round: 1, position: 0, nextMatchId: 3 }),
        createMatch(2, { round: 1, position: 1, nextMatchId: 4 }),
        createMatch(3, { round: 2, position: 0, nextMatchId: 5 }),
        createMatch(4, { round: 2, position: 1, nextMatchId: 5 }),
        createMatch(5, { round: 3, position: 0 }),
      ])

      const [first, second, third] = columns()
      expect(connectorsOfColumn(first)).toEqual([
        { in: false, out: true, join: null },
        { in: false, out: true, join: null },
      ])
      expect(connectorsOfColumn(second)).toEqual([
        { in: true, out: true, join: 'first' },
        { in: true, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(third)).toEqual([
        { in: true, out: false, join: null },
      ])
    })

    it('should not draw the lines to matches of other brackets', () => {
      // the final leads to the grand final, the semi-finals send their losers to the third place match
      renderBracket(
        eliminationMatches(2).map((match) => ({
          ...match,
          nextMatchId: match.round === 2 ? 900 : match.nextMatchId,
          loserNextMatchId: match.round === 1 ? 901 : null,
          loserNextSlot: match.round === 1 ? match.position : null,
        })),
      )

      const [semiFinals, final] = columns()
      expect(connectorsOfColumn(semiFinals)).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
      expect(connectorsOfColumn(final)).toEqual([
        { in: true, out: false, join: null },
      ])
    })

    it('should draw no lines for a match that leads to a match of another bracket', () => {
      renderBracket([
        createMatch(1, {
          stage: TournamentMatchStage.BRACKET,
          nextMatchId: 900,
        }),
      ])

      expect(connectorsOfColumn(columns()[0])).toEqual([
        { in: false, out: false, join: null },
      ])
    })

    it('should draw the lines of a bye that has a team', () => {
      renderBracket(
        eliminationMatches(2).map((match) =>
          match.id === 2
            ? {
                ...match,
                isBye: true,
                status: DONE,
                teams: [createMatchTeam(3, 0, { rank: 1 })],
              }
            : match,
        ),
      )

      expect(connectorsOfColumn(columns()[0])).toEqual([
        { in: false, out: true, join: 'first' },
        { in: false, out: true, join: 'last' },
      ])
    })

    it('should keep the slot of a bye without teams empty, without a card or a line', () => {
      renderBracket([
        createMatch(1, {
          round: 1,
          position: 0,
          isBye: true,
          status: DONE,
          nextMatchId: 3,
        }),
        createMatch(2, {
          round: 1,
          position: 1,
          status: READY,
          nextMatchId: 4,
          teams: [createMatchTeam(1, 0), createMatchTeam(2, 1)],
        }),
        createMatch(3, {
          round: 2,
          position: 0,
          isBye: true,
          status: DONE,
          teams: [createMatchTeam(3, 1, { rank: 1 })],
        }),
        createMatch(4, { round: 2, position: 1, status: PENDING }),
      ])

      const [first, second] = columns()
      expect(slotsOf(first)).toHaveLength(2)
      expect(cardsOf(first)).toHaveLength(1)
      expect(connectorsOfColumn(first)).toEqual([
        { in: false, out: false, join: null },
        { in: false, out: true, join: null },
      ])
      expect(slotsOf(second)).toHaveLength(2)
      expect(cardsOf(second)).toHaveLength(2)
      expect(connectorsOfColumn(second)).toEqual([
        { in: false, out: false, join: null },
        { in: true, out: false, join: null },
      ])
    })
  })
})
