// @vitest-environment jsdom
import { reactive } from 'vue'
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import AdminGamesFilter from './AdminGamesFilter.vue'

// The filter panel only renders its fields once it is opened
const renderOpenFilter = async (filter: { search: string }) => {
  const result = renderComponent(AdminGamesFilter, {
    props: { modelValue: filter },
  })
  await userEvent.click(screen.getByTestId('table-filter-accordion'))
  return result
}

describe('AdminGamesFilter', () => {
  it('should show the search of the filter in the search field', async () => {
    await renderOpenFilter(reactive({ search: 'Doom' }))

    expect(
      screen.getByRole('textbox', { name: 'pages.gamesAdmin.search' }),
    ).toHaveValue('Doom')
  })

  it('should write the typed search into the filter', async () => {
    const filter = reactive({ search: '' })
    await renderOpenFilter(filter)

    await userEvent.type(
      screen.getByRole('textbox', { name: 'pages.gamesAdmin.search' }),
      'Quake',
    )

    expect(filter.search).toBe('Quake')
  })

  it('should show the active search as filter chip', async () => {
    const filter = reactive({ search: '' })
    await renderOpenFilter(filter)

    expect(screen.queryByTestId('chip-remove-search')).not.toBeInTheDocument()

    await userEvent.type(
      screen.getByRole('textbox', { name: 'pages.gamesAdmin.search' }),
      'Quake',
    )

    expect(screen.getByTestId('chip-remove-search')).toHaveTextContent(
      'search: Quake',
    )
  })

  it('should clear the search when its filter chip is closed', async () => {
    const filter = reactive({ search: 'Doom' })
    await renderOpenFilter(filter)

    await userEvent.click(
      within(screen.getByTestId('chip-remove-search')).getByRole('button', {
        name: 'Close',
      }),
    )

    expect(filter.search).toBeUndefined()
    expect(
      screen.getByRole('textbox', { name: 'pages.gamesAdmin.search' }),
    ).toHaveValue('')
    expect(screen.queryByTestId('chip-remove-search')).not.toBeInTheDocument()
  })
})
