// @vitest-environment jsdom
import { reactive } from 'vue'
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import AdminGamesFilter from './AdminGamesFilter.vue'

const renderFilter = (filter: { search: string; onlyUnmerged: boolean }) => {
  return renderComponent(AdminGamesFilter, {
    props: { modelValue: filter },
  })
}

const getSearchField = () => {
  return screen.getByRole('textbox', { name: 'pages.gamesAdmin.search' })
}

describe('AdminGamesFilter', () => {
  it('should show the search field without opening anything first', () => {
    renderFilter(reactive({ search: '', onlyUnmerged: false }))

    expect(getSearchField()).toBeVisible()
  })

  it('should show the search of the filter in the search field', () => {
    renderFilter(reactive({ search: 'Doom', onlyUnmerged: false }))

    expect(getSearchField()).toHaveValue('Doom')
  })

  it('should write the typed search into the filter', async () => {
    const filter = reactive({ search: '', onlyUnmerged: false })
    renderFilter(filter)

    await userEvent.type(getSearchField(), 'Quake')

    expect(filter.search).toBe('Quake')
  })

  it('should empty the search with the clear button', async () => {
    const filter = reactive({ search: 'Doom', onlyUnmerged: false })
    renderFilter(filter)

    await userEvent.click(
      screen.getByRole('button', { name: 'Clear pages.gamesAdmin.search' }),
    )

    expect(filter.search).toBe('')
    expect(getSearchField()).toHaveValue('')
  })
})
