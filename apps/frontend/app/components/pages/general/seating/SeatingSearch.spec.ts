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
  nickname: string | null = null,
): DraftSeat => ({
  key,
  side: SeatingSide.LEFT,
  position: 0,
  label,
  occupant: username
    ? { id: Number(label), username, nickname, clanTag: null }
    : null,
})

const seats = [
  seat('s1', '1', 'gordon'),
  seat('s10', '10', null),
  seat('s2', '2', null),
  seat('s3', '3', 'alyx', 'Zed'),
]

const openSearch = async (query = '') => {
  const field = screen.getByRole('combobox', { name: 'pages.seating.search' })
  await userEvent.click(field)
  if (query) {
    await userEvent.type(field, query)
  }
}

const optionTitles = async () =>
  (await screen.findAllByRole('option')).map(
    (option) => option.querySelector('.v-list-item-title')?.textContent,
  )

describe('SeatingSearch', () => {
  it('should offer the seated people by the name they go by, then the free seats in order', async () => {
    renderComponent(SeatingSearch, { props: { seats } })

    await openSearch()

    expect(await optionTitles()).toEqual([
      'gordon',
      'Zed',
      'pages.seating.free',
      'pages.seating.free',
    ])
  })

  it.each([
    ['the username behind a nickname', 'aly', 's3'],
    ['a nickname', 'zed', 's3'],
    ['the label of a taken seat', '1', 's1'],
    ['the label of a free seat', '2', 's2'],
  ])('should find %s', async (_case, query, seatKey) => {
    const view = renderComponent(SeatingSearch, { props: { seats } })

    await openSearch(query)
    await userEvent.click((await screen.findAllByRole('option'))[0])

    expect(view.emitted('select')).toEqual([[seatKey]])
  })

  it('should tell the seat of the picked person', async () => {
    const view = renderComponent(SeatingSearch, { props: { seats } })

    await openSearch()
    await userEvent.click(await screen.findByRole('option', { name: /gordon/ }))

    expect(view.emitted('select')).toEqual([['s1']])
  })

  it('should lead to the seat again when the same person is picked once more', async () => {
    const view = renderComponent(SeatingSearch, { props: { seats } })

    await openSearch()
    await userEvent.click(await screen.findByRole('option', { name: /gordon/ }))
    await openSearch()
    await userEvent.click(await screen.findByRole('option', { name: /gordon/ }))

    expect(view.emitted('select')).toEqual([['s1'], ['s1']])
  })

  it('should drop the highlight once the field is cleared', async () => {
    const view = renderComponent(SeatingSearch, { props: { seats } })

    await openSearch()
    await userEvent.click(await screen.findByRole('option', { name: /gordon/ }))
    await userEvent.click(
      screen.getByRole('button', { name: /clear/i, hidden: true }),
    )

    expect(view.emitted('clear')).toEqual([[]])
  })
})
