// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { TournamentMatchStage } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import {
  createDetails,
  createMatch,
  createTeam,
} from '~~/tests/utils/tournamentDetails'
import OverlayBracket from './OverlayBracket.vue'

// a single elimination bracket with this many teams in its first round
const bracketOf = (teamCount: number) => {
  const matches = []
  let id = 1
  for (
    let round = 1, count = teamCount / 2;
    count >= 1;
    round += 1, count /= 2
  ) {
    for (let position = 0; position < count; position += 1) {
      matches.push(createMatch(id, { round, position }))
      id += 1
    }
  }
  return createDetails({
    teams: Array.from({ length: teamCount }, (_, index) =>
      createTeam(index + 1),
    ),
    matches,
  })
}

describe('OverlayBracket', () => {
  it('shows the whole bracket of 16 teams', () => {
    renderComponent(OverlayBracket, { props: { details: bracketOf(16) } })

    expect(screen.getAllByTestId('tournament-bracket-round')).toHaveLength(4)
  })

  it('shows the last three rounds of a bracket of more than 16 teams', () => {
    renderComponent(OverlayBracket, { props: { details: bracketOf(32) } })

    expect(screen.getAllByTestId('tournament-bracket-round')).toHaveLength(3)
  })

  // The grand final and the third place are stages of their own, which the bracket of the main stage left out
  it.each([
    [TournamentMatchStage.GRAND_FINAL, 'pages.tournaments.stages.grandFinal'],
    [TournamentMatchStage.THIRD_PLACE, 'pages.tournaments.stages.thirdPlace'],
  ])('shows the %s next to the bracket', (stage, title) => {
    const details = bracketOf(4)
    details.matches.push(createMatch(100, { stage }))
    renderComponent(OverlayBracket, { props: { details } })

    const finals = screen.getByTestId('overlay-bracket-finals')
    expect(
      within(finals).getByTestId('tournament-bracket-title'),
    ).toHaveTextContent(title)
    expect(
      within(finals).getAllByTestId('tournament-bracket-slot'),
    ).toHaveLength(1)
    expect(screen.getAllByTestId('tournament-bracket-round')).toHaveLength(3)
  })

  it('names the rounds of a grand final played again after a reset', () => {
    const details = bracketOf(4)
    details.matches.push(
      createMatch(100, { stage: TournamentMatchStage.GRAND_FINAL }),
      createMatch(101, { stage: TournamentMatchStage.GRAND_FINAL, round: 2 }),
    )
    renderComponent(OverlayBracket, { props: { details } })

    expect(
      within(screen.getByTestId('overlay-bracket-finals')).getAllByTestId(
        'tournament-bracket-round-label',
      ),
    ).toHaveLength(2)
  })

  it('shows no finals while the tournament has none', () => {
    renderComponent(OverlayBracket, { props: { details: bracketOf(4) } })

    expect(
      screen.queryByTestId('overlay-bracket-finals'),
    ).not.toBeInTheDocument()
  })

  it('renders nothing without a bracket', () => {
    renderComponent(OverlayBracket, { props: { details: createDetails() } })

    expect(screen.queryByTestId('overlay-bracket')).not.toBeInTheDocument()
  })
})
