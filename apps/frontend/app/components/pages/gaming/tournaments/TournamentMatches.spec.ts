// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  TournamentDetails,
  TournamentDetailsMatch,
} from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type { TournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import { toServedTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import { cellTexts } from '~~/tests/utils/tournamentTable'
import translateWithParams from '~~/tests/utils/translateWithParams'
import {
  createDetails,
  createMatch,
  createMatchTeam,
  createStandingRow,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import TournamentMatches from './TournamentMatches.vue'

const {
  SINGLE_ELIMINATION,
  PLACEMENT_ELIMINATION,
  DOUBLE_ELIMINATION,
  GROUPS_PLAYOFFS,
  ROUND_ROBIN,
  SWISS,
  FFA_RANK_POINTS,
  FFA_SCORE,
} = TournamentMode
const {
  BRACKET,
  LOSERS,
  GRAND_FINAL,
  THIRD_PLACE,
  PLACEMENT,
  GROUP,
  PLAYOFFS,
} = TournamentMatchStage
const { PENDING, READY, DONE } = TournamentMatchStatus

const teams = Array.from({ length: 12 }, (_, index) => createTeam(index + 1))

const detailsOf = (
  mode: TournamentMode,
  settings: TournamentSettings,
  overrides: Partial<Omit<TournamentDetails, 'tournament'>> = {},
) =>
  createDetails({
    tournament: {
      mode,
      status: TournamentStatus.RUNNING,
      settings: toServedTournamentSettings(mode, settings),
    },
    teams,
    ...overrides,
  })

const renderMatches = (details: TournamentDetails) =>
  renderComponent(TournamentMatches, {
    props: { details },
    global: {
      mocks: { $t: translateWithParams },
    },
  })

// A match with its teams in the slots 0, 1, …, ready to be played
const match = (
  id: number,
  stage: TournamentMatchStage,
  teamIds: number[],
  overrides: Partial<TournamentDetailsMatch> = {},
) =>
  createMatch(id, {
    stage,
    status: teamIds.length > 0 ? READY : PENDING,
    teams: teamIds.map((teamId, slot) => createMatchTeam(teamId, slot)),
    ...overrides,
  })

const sections = () => screen.getAllByTestId('tournament-matches-section')
const headingOf = (section: HTMLElement) =>
  within(section).getByRole('heading', { level: 2 }).textContent.trim()
const headings = () => sections().map(headingOf)
const sectionOf = (heading: string) => {
  const section = sections().find(
    (candidate) => headingOf(candidate) === heading,
  )
  if (!section) {
    throw new Error(`There is no section "${heading}" in ${headings().join()}`)
  }
  return section
}
const cardsOf = (section: HTMLElement) =>
  within(section).queryAllByTestId('tournament-match')
const rowsOf = (section: HTMLElement) =>
  within(section).getAllByTestId('tournament-table-row')
const bracketTitlesOf = (section: HTMLElement) =>
  within(section)
    .queryAllByTestId('tournament-bracket-title')
    .map((title) => title.textContent.trim())
const roundLabelsOf = (section: HTMLElement) =>
  within(section)
    .queryAllByTestId('tournament-bracket-round-label')
    .map((label) => label.textContent.trim())
const teamsOfCard = (card: HTMLElement) =>
  within(card)
    .getAllByTestId('tournament-match-team')
    .map((row) => row.textContent.trim())
const advancingOf = (section: HTMLElement) =>
  rowsOf(section).map(
    (row) =>
      within(row).queryAllByTestId('tournament-table-advancing').length > 0,
  )

const main = 'pages.tournaments.brackets.main'
const thirdPlace = 'pages.tournaments.stages.thirdPlace'

describe('TournamentMatches', () => {
  it('should have the test id of the matches tab on its root', () => {
    renderMatches(detailsOf(SINGLE_ELIMINATION, {}))

    expect(screen.getByTestId('tournament-matches')).toBeInTheDocument()
  })

  it('should show nothing without matches', () => {
    renderMatches(detailsOf(SINGLE_ELIMINATION, {}))

    expect(screen.queryByTestId('tournament-matches-section')).toBeNull()
  })

  describe('single elimination', () => {
    const bracket = () => [
      match(1, BRACKET, [1, 2], { round: 1, position: 0, nextMatchId: 3 }),
      match(2, BRACKET, [3, 4], { round: 1, position: 1, nextMatchId: 3 }),
      match(3, BRACKET, [], { round: 2, position: 0 }),
    ]

    it('should show the bracket under a heading', () => {
      renderMatches(detailsOf(SINGLE_ELIMINATION, {}, { matches: bracket() }))

      expect(headings()).toEqual([main])
      expect(cardsOf(sectionOf(main))).toHaveLength(3)
    })

    it('should show no third place match when there is none', () => {
      renderMatches(detailsOf(SINGLE_ELIMINATION, {}, { matches: bracket() }))

      expect(headings()).not.toContain(thirdPlace)
    })

    it('should show the third place match below the bracket when there is one', () => {
      renderMatches(
        detailsOf(
          SINGLE_ELIMINATION,
          { thirdPlaceMatch: true },
          {
            matches: [
              match(4, THIRD_PLACE, [], { round: 2, position: 1 }),
              ...bracket(),
            ],
          },
        ),
      )

      expect(headings()).toEqual([main, thirdPlace])
      // the bracket keeps its own matches
      expect(cardsOf(sectionOf(main))).toHaveLength(3)
      expect(cardsOf(sectionOf(thirdPlace))).toHaveLength(1)
    })

    it('should show the teams of a match with more than two teams in a row each and let the best ones move on', () => {
      renderMatches(
        detailsOf(
          SINGLE_ELIMINATION,
          { matchSize: 4, advancePerMatch: 2 },
          {
            matches: [
              createMatch(1, {
                stage: BRACKET,
                round: 1,
                status: DONE,
                nextMatchId: 2,
                teams: [1, 2, 3, 4].map((teamId, slot) =>
                  createMatchTeam(teamId, slot, { rank: slot + 1 }),
                ),
              }),
              match(2, BRACKET, [], { round: 2 }),
            ],
          },
        ),
      )

      const [first] = cardsOf(sectionOf(main))
      const rows = within(first).getAllByTestId('tournament-match-team')

      expect(rows).toHaveLength(4)
      expect(
        rows.map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, true, false, false])
    })

    it('should name the rounds of the bracket but not the single third place match twice', () => {
      renderMatches(
        detailsOf(
          SINGLE_ELIMINATION,
          { thirdPlaceMatch: true },
          {
            matches: [
              match(4, THIRD_PLACE, [], { round: 2, position: 1 }),
              ...bracket(),
            ],
          },
        ),
      )

      expect(roundLabelsOf(sectionOf(main))).toEqual([
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.final',
      ])
      expect(roundLabelsOf(sectionOf(thirdPlace))).toEqual([])
    })

    it('should select the match of the card that is clicked', async () => {
      const matches = bracket()
      const view = renderMatches(detailsOf(SINGLE_ELIMINATION, {}, { matches }))

      await userEvent.click(cardsOf(sectionOf(main))[1])

      expect(view.emitted('select')).toEqual([[matches[1]]])
    })
  })

  describe('placement elimination', () => {
    // 8 teams: the main bracket, the bracket for the places 5 to 8 (the four losers of the first round) and the match
    // for the places 3 and 4. The brackets come in the order the backend sends them, not by their places.
    const matches = () => [
      match(1, BRACKET, [1, 2], { round: 1, position: 0, nextMatchId: 3 }),
      match(2, BRACKET, [3, 4], { round: 1, position: 1, nextMatchId: 3 }),
      match(3, BRACKET, [], { round: 2, position: 0 }),
      match(23, PLACEMENT, [], { group: 5, round: 2, position: 0 }),
      match(21, PLACEMENT, [5, 6], {
        group: 5,
        round: 1,
        position: 0,
        nextMatchId: 23,
      }),
      match(22, PLACEMENT, [7, 8], {
        group: 5,
        round: 1,
        position: 1,
        nextMatchId: 23,
      }),
      match(20, PLACEMENT, [9, 10], { group: 3, round: 1, position: 0 }),
    ]
    const placements = 'pages.tournaments.brackets.placement'

    it('should show the main bracket first and the placement brackets after it', () => {
      renderMatches(
        detailsOf(PLACEMENT_ELIMINATION, {}, { matches: matches() }),
      )

      expect(headings()).toEqual([main, placements])
      expect(cardsOf(sectionOf(main))).toHaveLength(3)
    })

    it('should title each placement bracket with its places, the lowest places first', () => {
      renderMatches(
        detailsOf(PLACEMENT_ELIMINATION, {}, { matches: matches() }),
      )

      expect(bracketTitlesOf(sectionOf(placements))).toEqual([
        'pages.tournaments.stages.places {"from":3,"to":4}',
        'pages.tournaments.stages.places {"from":5,"to":8}',
      ])
    })

    it('should give each placement bracket only its own matches', () => {
      renderMatches(
        detailsOf(PLACEMENT_ELIMINATION, {}, { matches: matches() }),
      )

      const brackets = within(sectionOf(placements)).getAllByTestId(
        'tournament-bracket',
      )

      expect(
        brackets.map(
          (bracket) =>
            within(bracket).getAllByTestId('tournament-match').length,
        ),
      ).toEqual([1, 3])
    })

    it('should count the places of a bracket from its teams, not from its matches', () => {
      // a bracket of 3 teams: one has a bye, so 2 of its 3 matches hold a team less than 2
      renderMatches(
        detailsOf(
          PLACEMENT_ELIMINATION,
          {},
          {
            matches: [
              match(1, BRACKET, [1, 2], { round: 1 }),
              match(10, PLACEMENT, [3, 4], {
                group: 3,
                round: 1,
                position: 0,
                nextMatchId: 12,
              }),
              match(11, PLACEMENT, [5], {
                group: 3,
                round: 1,
                position: 1,
                nextMatchId: 12,
                isBye: true,
              }),
              match(12, PLACEMENT, [], { group: 3, round: 2, position: 0 }),
            ],
          },
        ),
      )

      expect(bracketTitlesOf(sectionOf(placements))).toEqual([
        'pages.tournaments.stages.places {"from":3,"to":5}',
      ])
    })

    it('should show a bracket that decides a single place by that place', () => {
      renderMatches(
        detailsOf(
          PLACEMENT_ELIMINATION,
          {},
          {
            matches: [
              match(1, BRACKET, [1, 2], { round: 1 }),
              match(10, PLACEMENT, [3], {
                group: 3,
                round: 1,
                isBye: true,
              }),
            ],
          },
        ),
      )

      expect(bracketTitlesOf(sectionOf(placements))).toEqual([
        'pages.tournaments.stages.place {"from":3}',
      ])
    })

    it('should show no heading for placement brackets before there are any', () => {
      renderMatches(
        detailsOf(
          PLACEMENT_ELIMINATION,
          {},
          { matches: matches().filter((entry) => entry.stage === BRACKET) },
        ),
      )

      expect(headings()).toEqual([main])
    })

    it('should draw the matches of the brackets with the size and the advancing teams of the settings', () => {
      renderMatches(
        detailsOf(
          PLACEMENT_ELIMINATION,
          { matchSize: 4, advancePerMatch: 2 },
          {
            matches: [
              match(1, BRACKET, [], { round: 2 }),
              createMatch(2, {
                stage: PLACEMENT,
                group: 3,
                round: 1,
                status: DONE,
                nextMatchId: 3,
                teams: [1, 2, 3, 4].map((teamId, slot) =>
                  createMatchTeam(teamId, slot, { rank: slot + 1 }),
                ),
              }),
              match(3, PLACEMENT, [], { group: 3, round: 2 }),
            ],
          },
        ),
      )

      const [first] = cardsOf(sectionOf(placements))
      const rows = within(first).getAllByTestId('tournament-match-team')

      expect(rows).toHaveLength(4)
      expect(
        rows.map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, true, false, false])
    })
  })

  describe('double elimination', () => {
    const matches = () => [
      match(1, BRACKET, [1, 2], { round: 1, position: 0, nextMatchId: 3 }),
      match(2, BRACKET, [3, 4], { round: 1, position: 1, nextMatchId: 3 }),
      match(3, BRACKET, [], { round: 2, position: 0 }),
      match(4, LOSERS, [], { round: 1, position: 0, nextMatchId: 5 }),
      match(5, LOSERS, [], { round: 2, position: 0 }),
      match(6, GRAND_FINAL, [], { round: 1, position: 0 }),
    ]

    it('should show the winners bracket, the losers bracket and the grand final', () => {
      renderMatches(detailsOf(DOUBLE_ELIMINATION, {}, { matches: matches() }))

      expect(headings()).toEqual([
        'pages.tournaments.brackets.winners',
        'pages.tournaments.brackets.losers',
        'pages.tournaments.stages.grandFinal',
      ])
    })

    it('should name the rounds of the winners and the losers bracket but not the single grand final twice', () => {
      renderMatches(detailsOf(DOUBLE_ELIMINATION, {}, { matches: matches() }))

      expect(
        roundLabelsOf(sectionOf('pages.tournaments.brackets.winners')),
      ).toEqual([
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.winnersFinal',
      ])
      expect(
        roundLabelsOf(sectionOf('pages.tournaments.brackets.losers')),
      ).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.round {"n":2}',
      ])
      expect(
        roundLabelsOf(sectionOf('pages.tournaments.stages.grandFinal')),
      ).toEqual([])
    })

    it('should name both grand finals once the bracket is reset', () => {
      renderMatches(
        detailsOf(
          DOUBLE_ELIMINATION,
          {},
          {
            matches: [
              ...matches().slice(0, 5),
              match(6, GRAND_FINAL, [1, 3], {
                round: 1,
                position: 0,
                nextMatchId: 7,
              }),
              match(7, GRAND_FINAL, [1, 3], { round: 2, position: 0 }),
            ],
          },
        ),
      )

      expect(
        roundLabelsOf(sectionOf('pages.tournaments.stages.grandFinal')),
      ).toEqual([
        'pages.tournaments.stages.grandFinal',
        'pages.tournaments.stages.grandFinalReset',
      ])
    })

    it('should put the matches of each stage under its heading', () => {
      renderMatches(detailsOf(DOUBLE_ELIMINATION, {}, { matches: matches() }))

      expect(sections().map((section) => cardsOf(section).length)).toEqual([
        3, 2, 1,
      ])
    })

    it('should draw the losers bracket 1v1 with one team moving on, whatever the settings say', () => {
      // the engine counts the same for every stage but the bracket and the placement brackets
      const details = detailsOf(
        DOUBLE_ELIMINATION,
        {},
        {
          matches: [
            createMatch(2, {
              stage: LOSERS,
              round: 1,
              status: DONE,
              nextMatchId: 3,
              teams: [
                createMatchTeam(1, 0, { rank: 1 }),
                createMatchTeam(2, 1, { rank: 2 }),
              ],
            }),
            match(3, LOSERS, [], { round: 2 }),
          ],
        },
      )
      details.tournament.settings = {
        ...details.tournament.settings,
        matchSize: 4,
        advancePerMatch: 2,
      }
      renderMatches(details)

      const [losersCard] = cardsOf(
        sectionOf('pages.tournaments.brackets.losers'),
      )
      const rows = within(losersCard).getAllByTestId('tournament-match-team')

      expect(rows).toHaveLength(2)
      expect(
        rows.map((row) => row.classList.contains('match-card__team--winner')),
      ).toEqual([true, false])
    })

    it('should show no heading for a stage without matches', () => {
      renderMatches(
        detailsOf(
          DOUBLE_ELIMINATION,
          {},
          { matches: matches().filter((entry) => entry.stage !== LOSERS) },
        ),
      )

      expect(headings()).toEqual([
        'pages.tournaments.brackets.winners',
        'pages.tournaments.stages.grandFinal',
      ])
    })
  })

  describe('groups with playoffs', () => {
    // Two groups of three teams, the teams of group 2 are 4 to 6
    const groups = () => [
      {
        group: 1,
        standings: [1, 2, 3].map((teamId, index) =>
          createStandingRow(teamId, {
            place: index + 1,
            played: 1,
            points: 3 - index,
          }),
        ),
      },
      {
        group: 2,
        standings: [4, 5, 6].map((teamId, index) =>
          createStandingRow(teamId, {
            place: index + 1,
            played: 1,
            points: 3 - index,
          }),
        ),
      },
    ]
    const groupMatches = () => [
      match(1, GROUP, [1, 2], { group: 1, round: 1, position: 0 }),
      match(2, GROUP, [1, 3], { group: 1, round: 2, position: 0 }),
      match(3, GROUP, [2, 3], { group: 1, round: 3, position: 0 }),
      match(4, GROUP, [4, 5], { group: 2, round: 1, position: 0 }),
      match(5, GROUP, [4, 6], { group: 2, round: 2, position: 0 }),
    ]
    const playoffMatches = () => [
      match(10, PLAYOFFS, [1, 5], { round: 1, position: 0, nextMatchId: 12 }),
      match(11, PLAYOFFS, [4, 2], { round: 1, position: 1, nextMatchId: 12 }),
      match(12, PLAYOFFS, [], { round: 2, position: 0 }),
      match(13, THIRD_PLACE, [], { round: 2, position: 1 }),
    ]
    const groupA = 'pages.tournaments.stages.group {"name":"A"}'
    const groupB = 'pages.tournaments.stages.group {"name":"B"}'

    it('should show a section per group, then nothing before the playoffs exist', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          { matches: groupMatches(), groups: groups() },
        ),
      )

      expect(headings()).toEqual([groupA, groupB])
    })

    it('should show the table of each group with its teams', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          { matches: groupMatches(), groups: groups() },
        ),
      )

      expect(screen.getAllByRole('table')).toHaveLength(2)
      expect(rowsOf(sectionOf(groupA)).map((row) => cellTexts(row)[1])).toEqual(
        ['Team 1', 'Team 2', 'Team 3'],
      )
      expect(rowsOf(sectionOf(groupB)).map((row) => cellTexts(row)[1])).toEqual(
        ['Team 4', 'Team 5', 'Team 6'],
      )
    })

    it('should mark the first two rows of each table as going through', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          { matches: groupMatches(), groups: groups() },
        ),
      )

      expect(advancingOf(sectionOf(groupA))).toEqual([true, true, false])
      expect(advancingOf(sectionOf(groupB))).toEqual([true, true, false])
    })

    it('should mark as many rows as advance from a group', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          { advancePerGroup: 1 },
          { matches: groupMatches(), groups: groups() },
        ),
      )

      expect(advancingOf(sectionOf(groupA))).toEqual([true, false, false])
    })

    it('should mark no row of a group before it has a result, the order is the seeds then', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          {
            matches: groupMatches(),
            groups: groups().map(({ group, standings }) => ({
              group,
              standings: standings.map((row) => ({
                ...row,
                played: 0,
                points: 0,
              })),
            })),
          },
        ),
      )

      expect(advancingOf(sectionOf(groupA))).toEqual([false, false, false])
      expect(advancingOf(sectionOf(groupB))).toEqual([false, false, false])
    })

    it('should mark the rows of a group once one of its teams has played', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          {
            matches: groupMatches(),
            groups: [
              {
                group: 1,
                standings: [1, 2, 3].map((teamId, index) =>
                  createStandingRow(teamId, {
                    place: index + 1,
                    played: index === 2 ? 1 : 0,
                    points: 0,
                  }),
                ),
              },
              { group: 2, standings: groups()[1].standings },
            ],
          },
        ),
      )

      expect(advancingOf(sectionOf(groupA))).toEqual([true, true, false])
    })

    it('should list the matches of a group by round under its table', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          { matches: groupMatches(), groups: groups() },
        ),
      )

      const a = sectionOf(groupA)
      const b = sectionOf(groupB)

      expect(cardsOf(a).map(teamsOfCard)).toEqual([
        ['Team 1', 'Team 2'],
        ['Team 1', 'Team 3'],
        ['Team 2', 'Team 3'],
      ])
      expect(cardsOf(b).map(teamsOfCard)).toEqual([
        ['Team 4', 'Team 5'],
        ['Team 4', 'Team 6'],
      ])
      expect(
        within(a)
          .getAllByTestId('tournament-match-list-title')
          .map((title) => title.textContent.trim()),
      ).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.round {"n":2}',
        'pages.tournaments.stages.round {"n":3}',
      ])
    })

    it('should show the playoffs and the third place match after the groups once they exist', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          { thirdPlaceMatch: true },
          {
            matches: [...playoffMatches(), ...groupMatches()],
            groups: groups(),
          },
        ),
      )

      expect(headings()).toEqual([
        groupA,
        groupB,
        'pages.tournaments.stages.playoffs',
        thirdPlace,
      ])
      expect(
        cardsOf(sectionOf('pages.tournaments.stages.playoffs')),
      ).toHaveLength(3)
      expect(cardsOf(sectionOf(thirdPlace))).toHaveLength(1)
    })

    it('should name the rounds of the playoffs but not the single third place match twice', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          { thirdPlaceMatch: true },
          {
            matches: [...playoffMatches(), ...groupMatches()],
            groups: groups(),
          },
        ),
      )

      expect(
        roundLabelsOf(sectionOf('pages.tournaments.stages.playoffs')),
      ).toEqual([
        'pages.tournaments.stages.semiFinal',
        'pages.tournaments.stages.final',
      ])
      expect(roundLabelsOf(sectionOf(thirdPlace))).toEqual([])
    })

    it('should show the playoffs without a third place match', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          {
            matches: [
              ...groupMatches(),
              ...playoffMatches().filter((entry) => entry.stage === PLAYOFFS),
            ],
            groups: groups(),
          },
        ),
      )

      expect(headings()).toEqual([
        groupA,
        groupB,
        'pages.tournaments.stages.playoffs',
      ])
    })

    it('should keep the tables of the groups in the order of their numbers', () => {
      renderMatches(
        detailsOf(
          GROUPS_PLAYOFFS,
          {},
          { matches: groupMatches(), groups: groups().reverse() },
        ),
      )

      expect(headings()).toEqual([groupA, groupB])
    })
  })

  describe('round robin', () => {
    const matches = () => [
      match(1, TournamentMatchStage.ROUND, [1, 2], { round: 1, position: 0 }),
      match(2, TournamentMatchStage.ROUND, [3, 4], { round: 1, position: 1 }),
      match(3, TournamentMatchStage.ROUND, [1, 3], { round: 2, position: 0 }),
      match(4, TournamentMatchStage.ROUND, [2, 4], { round: 2, position: 1 }),
    ]
    const standings = () =>
      [1, 2, 3, 4].map((teamId) => createStandingRow(teamId, { points: 0 }))

    it('should show the table and the matches', () => {
      renderMatches(
        detailsOf(
          ROUND_ROBIN,
          {},
          { matches: matches(), standings: standings() },
        ),
      )

      expect(headings()).toEqual([
        'pages.tournaments.table.header',
        'pages.tournaments.tabs.matches',
      ])
      expect(rowsOf(sectionOf('pages.tournaments.table.header'))).toHaveLength(
        4,
      )
      expect(cardsOf(sectionOf('pages.tournaments.tabs.matches'))).toHaveLength(
        4,
      )
    })

    it('should name the rounds of the matches', () => {
      renderMatches(
        detailsOf(
          ROUND_ROBIN,
          {},
          { matches: matches(), standings: standings() },
        ),
      )

      expect(
        within(sectionOf('pages.tournaments.tabs.matches'))
          .getAllByTestId('tournament-match-list-title')
          .map((title) => title.textContent.trim()),
      ).toEqual([
        'pages.tournaments.stages.round {"n":1}',
        'pages.tournaments.stages.round {"n":2}',
      ])
    })

    it('should mark no team as going through', () => {
      renderMatches(
        detailsOf(
          ROUND_ROBIN,
          {},
          { matches: matches(), standings: standings() },
        ),
      )

      expect(
        screen.queryAllByTestId('tournament-table-advancing'),
      ).toHaveLength(0)
    })

    it('should mark the own team in the table and in the matches', () => {
      renderMatches(
        detailsOf(
          ROUND_ROBIN,
          {},
          { matches: matches(), standings: standings(), ownTeamId: 3 },
        ),
      )

      expect(
        rowsOf(sectionOf('pages.tournaments.table.header')).map((row) =>
          row.getAttribute('aria-current'),
        ),
      ).toEqual([null, null, 'true', null])
      expect(
        screen
          .getAllByTestId('tournament-match-team')
          .filter((row) => row.classList.contains('match-card__team--own')),
      ).toHaveLength(2)
    })

    it('should select the match of the card that is clicked', async () => {
      const all = matches()
      const view = renderMatches(
        detailsOf(ROUND_ROBIN, {}, { matches: all, standings: standings() }),
      )

      await userEvent.click(screen.getAllByTestId('tournament-match')[2])

      expect(view.emitted('select')).toEqual([[all[2]]])
    })
  })

  describe('swiss', () => {
    const roundMatches = () => [
      match(1, TournamentMatchStage.ROUND, [1, 2], {
        round: 1,
        position: 0,
        status: DONE,
      }),
      match(2, TournamentMatchStage.ROUND, [3, 4], {
        round: 1,
        position: 1,
        status: DONE,
      }),
      match(3, TournamentMatchStage.ROUND, [1, 3], {
        round: 2,
        position: 0,
        status: DONE,
      }),
      match(4, TournamentMatchStage.ROUND, [2, 4], {
        round: 2,
        position: 1,
        status: DONE,
      }),
    ]
    const standings = () =>
      [1, 3, 2, 4].map((teamId, index) =>
        createStandingRow(teamId, { place: index + 1, played: 2 }),
      )
    const table = 'pages.tournaments.table.header'
    const rounds = 'pages.tournaments.tabs.matches'
    const topCut = 'pages.tournaments.stages.topCut'

    it('shows the table and the rounds, without a bracket before the top cut', () => {
      renderMatches(
        detailsOf(
          SWISS,
          { topCut: 2 },
          { matches: roundMatches(), standings: standings() },
        ),
      )

      expect(headings()).toEqual([table, rounds])
      expect(rowsOf(sectionOf(table))).toHaveLength(4)
      expect(
        within(sectionOf(rounds))
          .getAllByTestId('tournament-match-list-title')
          .map((title) => title.textContent.trim()),
      ).toEqual([
        'pages.tournaments.stages.swissRound {"n":1}',
        'pages.tournaments.stages.swissRound {"n":2}',
      ])
      expect(screen.queryByTestId('tournament-bracket')).toBeNull()
    })

    it('marks the teams of the top cut in the table once a round has a result', () => {
      renderMatches(
        detailsOf(
          SWISS,
          { topCut: 2 },
          { matches: roundMatches(), standings: standings() },
        ),
      )

      expect(advancingOf(sectionOf(table))).toEqual([true, true, false, false])
    })

    it('marks no team before a round has a result', () => {
      renderMatches(
        detailsOf(
          SWISS,
          { topCut: 2 },
          {
            matches: roundMatches(),
            standings: [1, 2, 3, 4].map((teamId) => createStandingRow(teamId)),
          },
        ),
      )

      expect(advancingOf(sectionOf(table))).toEqual([
        false,
        false,
        false,
        false,
      ])
    })

    it('shows the top cut bracket', () => {
      renderMatches(
        detailsOf(
          SWISS,
          { topCut: 2 },
          {
            matches: [...roundMatches(), match(5, PLAYOFFS, [1, 3])],
            standings: standings(),
          },
        ),
      )

      expect(headings()).toEqual([table, rounds, topCut])
      expect(cardsOf(sectionOf(topCut))).toHaveLength(1)
      expect(cardsOf(sectionOf(rounds))).toHaveLength(4)
    })
  })

  describe.each([[FFA_RANK_POINTS], [FFA_SCORE]])('%s', (mode) => {
    // 4 teams in heats of two, 3 rounds: the first round is done
    const matches = () => [
      match(1, TournamentMatchStage.ROUND, [1, 2], { round: 1, position: 0 }),
      match(2, TournamentMatchStage.ROUND, [3, 4], { round: 1, position: 1 }),
      match(3, TournamentMatchStage.ROUND, [1, 3], { round: 2, position: 0 }),
      match(4, TournamentMatchStage.ROUND, [2, 4], { round: 2, position: 1 }),
      match(5, TournamentMatchStage.ROUND, [1, 4], { round: 3, position: 0 }),
      match(6, TournamentMatchStage.ROUND, [2, 3], { round: 3, position: 1 }),
    ]
    const standings = () => [
      createStandingRow(1, {
        place: 1,
        points: 10,
        roundValues: [10, null, null],
      }),
      createStandingRow(3, {
        place: 2,
        points: 10,
        roundValues: [10, null, null],
      }),
      createStandingRow(2, {
        place: 3,
        points: 8,
        roundValues: [8, null, null],
      }),
      createStandingRow(4, {
        place: 3,
        points: 8,
        roundValues: [8, null, null],
      }),
    ]

    it('should show the leaderboard and the matches', () => {
      renderMatches(
        detailsOf(mode, {}, { matches: matches(), standings: standings() }),
      )

      expect(headings()).toEqual([
        'pages.tournaments.leaderboard.header',
        'pages.tournaments.tabs.matches',
      ])
    })

    it('should show a column per round of the settings and the points of the teams', () => {
      renderMatches(
        detailsOf(
          mode,
          { rounds: 3 },
          { matches: matches(), standings: standings() },
        ),
      )

      const section = sectionOf('pages.tournaments.leaderboard.header')

      expect(within(section).getAllByRole('columnheader')).toHaveLength(6)
      expect(rowsOf(section).map((row) => cellTexts(row))).toEqual([
        ['1', 'Team 1', '10', '–', '–', '10'],
        ['2', 'Team 3', '10', '–', '–', '10'],
        ['3', 'Team 2', '8', '–', '–', '8'],
        ['3', 'Team 4', '8', '–', '–', '8'],
      ])
    })

    it('should list the heats by round with the heading of an FFA round', () => {
      renderMatches(
        detailsOf(mode, {}, { matches: matches(), standings: standings() }),
      )

      const section = sectionOf('pages.tournaments.tabs.matches')

      expect(
        within(section)
          .getAllByTestId('tournament-match-list-title')
          .map((title) => title.textContent.trim()),
      ).toEqual([
        'pages.tournaments.stages.ffaRound {"n":1}',
        'pages.tournaments.stages.ffaRound {"n":2}',
        'pages.tournaments.stages.ffaRound {"n":3}',
      ])
      expect(cardsOf(section)).toHaveLength(6)
    })

    it('should show all teams of a heat when the match size is null', () => {
      renderMatches(
        detailsOf(
          mode,
          { matchSize: null },
          {
            matches: [
              match(1, TournamentMatchStage.ROUND, [1, 2, 3, 4, 5], {
                round: 1,
              }),
            ],
            standings: [],
          },
        ),
      )

      expect(teamsOfCard(screen.getByTestId('tournament-match'))).toEqual([
        'Team 1',
        'Team 2',
        'Team 3',
        'Team 4',
        'Team 5',
      ])
    })

    it('should show only the teams of a heat that is smaller than the match size', () => {
      // 5 teams in heats of at most 4 are two heats of 3 and 2 teams
      renderMatches(
        detailsOf(
          mode,
          { matchSize: 4 },
          {
            matches: [
              match(1, TournamentMatchStage.ROUND, [1, 2, 3], {
                round: 1,
                position: 0,
              }),
              match(2, TournamentMatchStage.ROUND, [4, 5], {
                round: 1,
                position: 1,
              }),
            ],
            standings: [],
          },
        ),
      )

      expect(
        screen
          .getAllByTestId('tournament-match')
          .map((card) => teamsOfCard(card).length),
      ).toEqual([3, 2])
    })

    it('should select the match of the card that is clicked', async () => {
      const all = matches()
      const view = renderMatches(
        detailsOf(mode, {}, { matches: all, standings: standings() }),
      )

      await userEvent.click(screen.getAllByTestId('tournament-match')[4])

      expect(view.emitted('select')).toEqual([[all[4]]])
    })
  })
})
