// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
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

  it('renders nothing without a bracket', () => {
    renderComponent(OverlayBracket, { props: { details: createDetails() } })

    expect(screen.queryByTestId('overlay-bracket')).not.toBeInTheDocument()
  })
})
