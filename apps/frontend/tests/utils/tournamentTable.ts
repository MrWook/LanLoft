import { screen, within } from '@testing-library/vue'

// The rows of the tournament tables on the page: the league table, the leaderboard and the places
export const tableRows = () => screen.getAllByTestId('tournament-table-row')

// What the cells of a row show, whitespace squeezed
export const cellTexts = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())
