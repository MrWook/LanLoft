import { screen, within } from '@testing-library/vue'

// The rows of the tournament tables on the page: the league table, the leaderboard and the places
export const tableRows = () => screen.getAllByTestId('tournament-table-row')

// What the cells of a row show, whitespace squeezed
export const cellTexts = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.replace(/\s+/g, ' ').trim())

// What the headings of the columns show, without the full words of the abbreviated ones that only screen readers read
export const headerTexts = (container: HTMLElement = document.body) =>
  within(container)
    .getAllByRole('columnheader')
    .map((header) => {
      const shown = header.cloneNode(true) as HTMLElement
      shown.querySelectorAll('.d-sr-only').forEach((part) => {
        part.remove()
      })
      return shown.textContent.replace(/\s+/g, ' ').trim()
    })
