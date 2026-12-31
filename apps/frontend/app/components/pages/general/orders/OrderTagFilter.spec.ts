// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { EMPTY_TAG_FILTER, type TagFilter } from '~/utils/itemTags'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderTagFilter from './OrderTagFilter.vue'

// The filter is a v-model, so a host keeps what it reports
const renderFilter = (initial: TagFilter = EMPTY_TAG_FILTER) => {
  const filter = ref(initial)
  const Host = defineComponent({
    components: { OrderTagFilter },
    setup: () => ({ filter }),
    template: '<OrderTagFilter v-model="filter" />',
  })
  renderComponent(Host)
  return filter
}

describe('OrderTagFilter', () => {
  it('should offer the diets as chips', () => {
    renderFilter()

    expect(screen.getByText('pages.orders.tags.vegetarian')).toBeVisible()
    expect(screen.getByText('pages.orders.tags.vegan')).toBeVisible()
  })

  it('should hint that only what the kiosk tagged is filtered', () => {
    renderFilter()

    expect(screen.getByText('pages.orders.filter.withoutHint')).toBeVisible()
  })

  it('should choose and drop a diet', async () => {
    const filter = renderFilter()

    await userEvent.click(screen.getByText('pages.orders.tags.vegan'))
    expect(filter.value.diets).toEqual([2])

    await userEvent.click(screen.getByText('pages.orders.tags.vegan'))
    expect(filter.value.diets).toEqual([])
  })

  it('should choose what to go without from the contents and the allergens', async () => {
    const filter = renderFilter()

    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.orders.filter.without' }),
    )
    expect(await screen.findByText('pages.orders.tags.caffeine')).toBeVisible()
    await userEvent.click(await screen.findByText('pages.orders.tags.milk'))

    expect(filter.value.without).toEqual([11])
    expect(filter.value.diets).toEqual([])
  })

  it('should not offer the diets to go without', async () => {
    renderFilter()

    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.orders.filter.without' }),
    )
    await screen.findByText('pages.orders.tags.milk')

    // the only vegan text left is the chip
    expect(screen.getAllByText('pages.orders.tags.vegan')).toHaveLength(1)
  })
})
