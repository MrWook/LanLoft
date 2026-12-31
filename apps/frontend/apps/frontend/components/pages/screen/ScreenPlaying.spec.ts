// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { type GamesListPayloadEntry } from '@repo/shared/src/api/gaming/playing/gamesList.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenPlaying from './ScreenPlaying.vue'

const game = (name: string, playerAmount: number): GamesListPayloadEntry => ({
  gameName: name,
  gamedigId: null,
  etiGameId: name.toLowerCase(),
  playerAmount,
  players: [],
})

describe('screen playing', () => {
  it('should show the top 5 games by player count', () => {
    renderComponent(ScreenPlaying, {
      props: {
        // out of order and one too many
        games: [
          game('Fifth', 2),
          game('Seventh', 1),
          game('First', 9),
          game('Third', 5),
          game('Sixth', 2),
          game('Second', 7),
          game('Fourth', 3),
        ],
      },
    })

    const names = screen
      .getAllByTestId('screen-playing-game')
      .map((element) => element.textContent)
    expect(names).toHaveLength(5)
    expect(names[0]).toContain('First')
    expect(names[1]).toContain('Second')
    expect(names[2]).toContain('Third')
    expect(names[3]).toContain('Fourth')
    expect(screen.queryByText('Seventh')).not.toBeInTheDocument()
  })
})
