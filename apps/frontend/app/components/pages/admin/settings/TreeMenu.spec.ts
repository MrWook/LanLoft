// @vitest-environment jsdom
import { defineComponent, h, ref, type PropType } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { MenuRoutes } from '~/composables/useSettings'
import TreeMenu from './TreeMenu.vue'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')

// Feeds the emitted selection back like `v-model` in the settings page does,
// and reports every emitted selection to onChange
const TreeMenuWithModel = defineComponent({
  props: {
    onChange: {
      type: Function as PropType<(value: string[]) => void>,
      required: true,
    },
  },
  setup: (props) => {
    const model = ref<string[]>([])
    return () =>
      h(TreeMenu, {
        'modelValue': model.value,
        'onUpdate:modelValue': (value: string[]) => {
          model.value = value
          props.onChange(value)
        },
      })
  },
})

const menu: MenuRoutes[] = [
  { id: 1, key: 'home', isActive: true },
  {
    id: 2,
    key: 'general',

    isActive: true,
    children: [
      { id: 3, key: 'rules', isActive: true },
      { id: 4, key: 'faq', isActive: false },
    ],
  },
  { id: 5, key: 'empty', isActive: false, children: [] },
]

const renderTreeMenu = async (menuRoutes = menu) => {
  setMenu(menuRoutes)
  const onChange = vi.fn()
  renderComponent(TreeMenuWithModel, { props: { onChange } })
  // The tree is filled on mount
  await screen.findAllByRole('treeitem')
  return { onChange }
}

const getCheckbox = (title: string | RegExp) => {
  return within(screen.getByRole('treeitem', { name: title })).getByRole(
    'checkbox',
    { hidden: true },
  )
}

describe('TreeMenu', () => {
  it('should show the top level menu entries with their children collapsed', async () => {
    await renderTreeMenu()

    expect(screen.getByText('pages.settings.menuSelection')).toBeVisible()
    expect(screen.getByTestId('tree-menu-hint')).toHaveTextContent(
      'pages.settings.menuSelectionHint',
    )
    expect(
      screen.getAllByRole('treeitem').map((item) => item.textContent),
    ).toEqual(['menu.home', 'menu.general.title', 'menu.empty.title'])
    expect(
      screen.getByRole('treeitem', { name: 'menu.general.title' }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('should show the children of a group once it is opened', async () => {
    await renderTreeMenu()

    await userEvent.click(screen.getByText('menu.general.title'))

    expect(
      screen.getAllByRole('treeitem').map((item) => item.textContent),
    ).toEqual([
      'menu.home',
      'menu.general.title',
      'menu.general.rules',
      'menu.general.faq',
      'menu.empty.title',
    ])
  })

  it('should show an entry with empty children as single entry', async () => {
    await renderTreeMenu()

    expect(
      screen.getByRole('treeitem', { name: 'menu.empty.title' }),
    ).not.toHaveAttribute('aria-expanded')
  })

  it.each<[string, MenuRoutes[], string[]]>([
    [
      'the active entries',
      [
        { id: 1, key: 'home', isActive: true },
        { id: 2, key: 'faq', isActive: false },
      ],
      ['home'],
    ],
    [
      'the active children of a group',
      [
        {
          id: 1,
          key: 'general',
          isActive: true,
          children: [
            { id: 2, key: 'rules', isActive: true },
            { id: 3, key: 'faq', isActive: false },
          ],
        },
      ],
      ['rules'],
    ],
    [
      'no active group without active children',
      [
        {
          id: 1,
          key: 'general',
          isActive: true,
          children: [{ id: 2, key: 'rules', isActive: false }],
        },
      ],
      [],
    ],
    [
      'the active entries of nested groups',
      [
        {
          id: 1,
          key: 'admin',
          isActive: true,
          children: [
            {
              id: 2,
              key: 'settings',
              isActive: true,
              children: [{ id: 3, key: 'menu', isActive: true }],
            },
            { id: 4, key: 'users', isActive: true },
          ],
        },
      ],
      ['menu', 'users'],
    ],
  ])('should preselect %s on mount', (_, menuRoutes, preselected) => {
    setMenu(menuRoutes)

    const view = renderComponent(TreeMenu)

    expect(view.emitted('update:modelValue')).toEqual([[preselected]])
  })

  it('should check the preselected entries', async () => {
    await renderTreeMenu()

    await userEvent.click(screen.getByText('menu.general.title'))

    expect(screen.getByRole('treeitem', { name: 'menu.home' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(
      screen.getByRole('treeitem', { name: 'menu.general.rules' }),
    ).toHaveAttribute('aria-selected', 'true')
    expect(
      screen.getByRole('treeitem', { name: 'menu.general.faq' }),
    ).toHaveAttribute('aria-selected', 'false')
  })

  it('should emit the selection with a checked entry', async () => {
    const { onChange } = await renderTreeMenu()
    await userEvent.click(screen.getByText('menu.general.title'))

    await userEvent.click(getCheckbox('menu.general.faq'))

    expect(onChange).toHaveBeenLastCalledWith(['home', 'rules', 'faq'])
  })

  it('should emit the selection without an unchecked entry', async () => {
    const { onChange } = await renderTreeMenu()

    await userEvent.click(getCheckbox('menu.home'))

    expect(onChange).toHaveBeenLastCalledWith(['rules'])
  })

  it('should check all children of a checked group', async () => {
    const { onChange } = await renderTreeMenu([
      {
        id: 1,
        key: 'general',

        children: [
          { id: 2, key: 'rules' },
          { id: 3, key: 'faq' },
        ],
      },
      { id: 4, key: 'home' },
    ])
    await userEvent.click(screen.getByText('menu.general.title'))

    await userEvent.click(getCheckbox('menu.general.title'))

    expect(onChange).toHaveBeenLastCalledWith(['rules', 'faq'])
  })

  describe('the settings page', () => {
    const systemMenu: MenuRoutes[] = [
      {
        id: 41,
        key: 'system',
        isActive: true,
        children: [
          { id: 21, key: 'settings', isActive: true },
          { id: 22, key: 'users', isActive: true },
        ],
      },
    ]

    it('should lock the box of the settings page with a hint', async () => {
      await renderTreeMenu(systemMenu)
      await userEvent.click(screen.getByText('menu.system.title'))

      expect(getCheckbox(/menu\.system\.settings/)).toBeDisabled()
      expect(
        screen.getByRole('treeitem', { name: /menu\.system\.settings/ }),
      ).toHaveTextContent('pages.settings.menuAlwaysOn')
      expect(getCheckbox('menu.system.users')).toBeEnabled()
      expect(getCheckbox('menu.system.title')).toBeEnabled()
    })

    it('should keep the settings page selected when its section is unticked', async () => {
      const { onChange } = await renderTreeMenu(systemMenu)
      await userEvent.click(screen.getByText('menu.system.title'))

      await userEvent.click(getCheckbox('menu.system.title'))

      expect(onChange).toHaveBeenLastCalledWith(['settings'])
    })
  })

  it('should emit the key of a checked entry with empty children', async () => {
    const { onChange } = await renderTreeMenu()

    await userEvent.click(getCheckbox('menu.empty.title'))

    expect(onChange).toHaveBeenLastCalledWith(['home', 'rules', 'empty'])
  })
})
