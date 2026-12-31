// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { DataTableHeader } from '~/types'
import DataTableCards from './DataTableCards.vue'

interface Game {
  id: number
  image: string
  name: string
  genre: string
}

const headers: DataTableHeader[] = [
  { key: 'image', title: '' },
  { key: 'name', title: 'Name' },
  { key: 'genre', title: 'Genre' },
  { key: 'actions', title: 'Actions' },
]

const games: Game[] = [
  { id: 1, image: 'quake.png', name: 'Quake', genre: 'Shooter' },
  { id: 2, image: 'doom.png', name: 'Doom', genre: 'Shooter' },
  { id: 3, image: 'aoe.png', name: 'Age of Empires', genre: 'Strategy' },
]

const actionsSlot = ({ item }: { item: Game }) =>
  h('button', { type: 'button' }, `edit ${item.name}`)

function renderCards(
  props: Record<string, unknown> = {},
  slots: Record<string, unknown> = {},
) {
  return renderComponent(DataTableCards, {
    props: { headers, items: games, itemValue: 'id', ...props },
    slots: { 'item.actions': actionsSlot, ...slots },
  })
}

const cardsView = () => within(screen.getByTestId('data-table-cards'))
const tableView = () => within(screen.getByTestId('data-table'))

const cardOf = (name: string) => {
  const card = cardsView().getByText(name).closest('li')
  if (!card) {
    throw new Error(`no card for ${name}`)
  }
  return within(card)
}

describe('DataTableCards', () => {
  it('should render the items as table and as cards', () => {
    renderCards()

    expect(tableView().getAllByRole('row')).toHaveLength(games.length + 1)
    expect(cardsView().getAllByTestId('data-table-card')).toHaveLength(
      games.length,
    )
  })

  it('should show the first titled column as the title of a card, with its actions next to it', () => {
    renderCards()

    const title = cardOf('Quake').getByText('Quake')
    expect(title).toHaveClass('data-table-cards__title')
    expect(
      cardOf('Quake').getByRole('button', { name: 'edit Quake' }),
    ).toBeInTheDocument()
  })

  it('should list the other titled columns as label and value, without the untitled ones', () => {
    renderCards()

    const card = cardOf('Quake')
    expect(card.getByText('Genre').tagName).toBe('DT')
    expect(card.getByText('Shooter').tagName).toBe('DD')
    expect(card.queryByText('Actions')).not.toBeInTheDocument()
    expect(card.queryByText('quake.png')).not.toBeInTheDocument()
  })

  it('should take the title of a card from the given column', () => {
    renderCards({ titleKey: 'genre' })

    expect(cardsView().getAllByText('Shooter')[0]).toHaveClass(
      'data-table-cards__title',
    )
    expect(cardOf('Quake').getByText('Name').tagName).toBe('DT')
  })

  it('should render a column through its slot in the table and in the cards', () => {
    renderCards(
      {},
      {
        'item.genre': ({ item }: { item: Game }) =>
          h('strong', `genre ${item.genre}`),
      },
    )

    expect(tableView().getByText('genre Strategy')).toBeInTheDocument()
    expect(
      cardOf('Age of Empires').getByText('genre Strategy'),
    ).toBeInTheDocument()
  })

  it('should render the top slot once, above both views', () => {
    renderCards({}, { top: () => h('p', 'merge bar') })

    expect(screen.getAllByText('merge bar')).toHaveLength(1)
  })

  it('should select an item by the checkbox of its card', async () => {
    const view = renderCards({ showSelect: true })

    await userEvent.click(
      cardOf('Doom').getByRole('checkbox', { name: 'Doom' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[[2]]])
  })

  it('should show the cards of the items that match the search', () => {
    renderCards({ search: 'strategy' })

    expect(cardsView().getAllByTestId('data-table-card')).toHaveLength(1)
    expect(cardsView().getByText('Age of Empires')).toBeInTheDocument()
  })

  it('should page the cards like the table', async () => {
    renderCards({ itemsPerPage: 2 })

    expect(cardsView().queryByText('Age of Empires')).not.toBeInTheDocument()
    await userEvent.click(cardsView().getByRole('button', { name: /2/ }))

    expect(cardsView().getByText('Age of Empires')).toBeInTheDocument()
    expect(tableView().getByText('Age of Empires')).toBeInTheDocument()
  })

  it('should show no pagination below the cards when they fit on one page', () => {
    renderCards()

    expect(cardsView().queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('should say that there is no data without items', () => {
    renderCards({ items: [] })

    expect(cardsView().getByText('No data available')).toBeInTheDocument()
  })

  it('should say that the items are loading instead of that there are none', () => {
    renderCards({ items: [], loading: true })

    expect(cardsView().getByText('Loading items...')).toBeInTheDocument()
    expect(cardsView().queryByText('No data available')).not.toBeInTheDocument()
  })

  it('should show the given text without items', () => {
    renderCards({ items: [], noDataText: 'No feedback yet' })

    expect(cardsView().getByText('No feedback yet')).toBeInTheDocument()
    expect(tableView().getByText('No feedback yet')).toBeInTheDocument()
  })
})
