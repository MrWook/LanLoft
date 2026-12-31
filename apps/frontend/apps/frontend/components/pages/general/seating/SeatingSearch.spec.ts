// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import type { DraftSeat } from '~/utils/seating/draft'
import SeatingSearch from './SeatingSearch.vue'

const seat = (
  key: string,
  label: string,
  username: string | null,
): DraftSeat => ({
  key,
  side: SeatingSide.LEFT,
  position: 0,
  label,
  occupant: username ? { id: Number(label), username, clanTag: null } : null,
})

const seats = [
  seat('s1', '1', 'gordon'),
  seat('s2', '2', null),
  seat('s3', '3', 'alyx'),
]

describe('SeatingSearch', () => {
  it('should offer the seated people by name', async () => {
    renderComponent(SeatingSearch, { props: { seats } })

    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.seating.search' }),
    )

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'alyx',
      'gordon',
    ])
  })

  it('should tell the seat of the picked person', async () => {
    const view = renderComponent(SeatingSearch, { props: { seats } })

    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.seating.search' }),
    )
    await userEvent.click(await screen.findByRole('option', { name: 'gordon' }))

    expect(view.emitted('select')).toEqual([['s1']])
  })
})
