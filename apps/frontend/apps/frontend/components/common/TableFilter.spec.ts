// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h, reactive } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import TableFilter from './TableFilter.vue'

const renderFilter = (filter: Record<string, unknown>) =>
  renderComponent(TableFilter, {
    props: { modelValue: filter },
    slots: { default: () => h('span', 'Filter fields') },
  })

describe('TableFilter', () => {
  it('should show the filter title', () => {
    renderFilter({})

    expect(screen.getByTestId('table-filter-accordion')).toHaveTextContent(
      'table.filter',
    )
  })

  it('should show a chip for every filled filter', () => {
    renderFilter({ search: 'doom', genre: '', publisher: null, minPlayers: 4 })

    expect(screen.getByTestId('chip-remove-search')).toHaveTextContent(
      'search: doom',
    )
    expect(screen.getByTestId('chip-remove-minPlayers')).toHaveTextContent(
      'minPlayers: 4',
    )
    expect(screen.queryByTestId('chip-remove-genre')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('chip-remove-publisher'),
    ).not.toBeInTheDocument()
  })

  it('should show a chip once a filter gets filled', async () => {
    const filter = reactive<Record<string, unknown>>({ search: '' })
    renderFilter(filter)

    filter.search = 'quake'

    expect(await screen.findByTestId('chip-remove-search')).toHaveTextContent(
      'search: quake',
    )
  })

  it('should remove the filter when its chip is closed', async () => {
    const filter = reactive<Record<string, unknown>>({
      search: 'doom',
      minPlayers: 4,
    })
    renderFilter(filter)

    await userEvent.click(
      within(screen.getByTestId('chip-remove-search')).getByRole('button'),
    )

    expect(filter).toEqual({ minPlayers: 4 })
    expect(screen.queryByTestId('chip-remove-search')).not.toBeInTheDocument()
    expect(screen.getByTestId('chip-remove-minPlayers')).toBeInTheDocument()
  })

  it('should not open the filter when a chip is closed', async () => {
    renderFilter(reactive({ search: 'doom' }))

    await userEvent.click(
      within(screen.getByTestId('chip-remove-search')).getByRole('button'),
    )

    expect(screen.getByTestId('table-filter-accordion')).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByText('Filter fields')).not.toBeInTheDocument()
  })

  it('should show the filter fields when opened', async () => {
    renderFilter({})
    expect(screen.queryByText('Filter fields')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('table-filter-accordion'))

    expect(await screen.findByText('Filter fields')).toBeVisible()
  })
})
