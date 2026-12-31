// @vitest-environment jsdom
import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import LayoutWidgetList from './LayoutWidgetList.vue'

const items = [
  { id: 1, text: 'Be nice' },
  { id: 2, text: 'No cheating' },
  { id: 3, text: 'Have fun' },
]

const renderList = (listItems = items) => {
  return renderComponent(LayoutWidgetList, {
    // render() does not infer the generic item type, which leaves no valid key
    props: { items: listItems, itemKey: 'id' as never },
    slots: {
      default: ({ item }: { item: (typeof items)[number] }) =>
        h('span', item.text),
    },
  })
}

describe('LayoutWidgetList', () => {
  it('should show every item through the slot in one card', () => {
    renderList()

    expect(screen.getAllByTestId('layout-widget-list')).toHaveLength(1)
    expect(
      screen
        .getAllByTestId('layout-widget-list-entry')
        .map((entry) => entry.textContent),
    ).toEqual(['Be nice', 'No cheating', 'Have fun'])
  })

  it('should hand the position of an item to the slot', () => {
    renderComponent(LayoutWidgetList, {
      props: { items, itemKey: 'id' as never },
      slots: {
        default: ({
          item,
          index,
        }: {
          item: (typeof items)[number]
          index: number
        }) => h('span', `${index}: ${item.text}`),
      },
    })

    expect(
      screen
        .getAllByTestId('layout-widget-list-entry')
        .map((entry) => entry.textContent),
    ).toEqual(['0: Be nice', '1: No cheating', '2: Have fun'])
  })

  it('should divide the entries from each other', () => {
    renderList()

    const content = screen.getByTestId('widget-content')
    expect(
      Array.from(content.children).map((child) =>
        child.classList.contains('v-divider')
          ? 'divider'
          : child.getAttribute('data-testid'),
      ),
    ).toEqual([
      'layout-widget-list-entry',
      'divider',
      'layout-widget-list-entry',
      'divider',
      'layout-widget-list-entry',
    ])
  })

  it('should not divide a single entry', () => {
    renderList([items[0]])

    expect(
      screen.getByTestId('widget-content').querySelector('.v-divider'),
    ).toBeNull()
  })
})
