// @vitest-environment jsdom
import { defineComponent, h, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import TreeMenu from './TreeMenu.vue'

// Feeds the emitted selection back like `v-model` in the settings page does,
// and reports every emitted selection to onChange
const TreeMenuWithModel = defineComponent({
  props: { onChange: { type: Function, required: true } },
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
  { id: 1, key: 'home', title: 'Home', isActive: true },
  {
    id: 2,
    key: 'general',
    title: 'General',
    isActive: true,
    children: [
      { id: 3, key: 'rules', title: 'Rules', isActive: true },
      { id: 4, key: 'faq', title: 'FAQ', isActive: false },
    ],
  },
  { id: 5, key: 'empty', title: 'Empty', isActive: false, children: [] },
]

const renderTreeMenu = async (menuRoutes = menu) => {
  useSettings().settings.value.menu = menuRoutes
  const onChange = vi.fn()
  renderComponent(TreeMenuWithModel, { props: { onChange } })
  // The tree is filled on mount
  await screen.findAllByRole('treeitem')
  return { onChange }
}

const getCheckbox = (title: string) => {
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
    ).toEqual(['Home', 'General', 'Empty'])
    expect(screen.getByRole('treeitem', { name: 'General' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('should show the children of a group once it is opened', async () => {
    await renderTreeMenu()

    await userEvent.click(screen.getByText('General'))

    expect(
      screen.getAllByRole('treeitem').map((item) => item.textContent),
    ).toEqual(['Home', 'General', 'Rules', 'FAQ', 'Empty'])
  })

  it('should show an entry with empty children as single entry', async () => {
    await renderTreeMenu()

    expect(screen.getByRole('treeitem', { name: 'Empty' })).not.toHaveAttribute(
      'aria-expanded',
    )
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
    useSettings().settings.value.menu = menuRoutes

    const view = renderComponent(TreeMenu)

    expect(view.emitted('update:modelValue')).toEqual([[preselected]])
  })

  it('should check the preselected entries', async () => {
    await renderTreeMenu()

    await userEvent.click(screen.getByText('General'))

    expect(screen.getByRole('treeitem', { name: 'Home' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('treeitem', { name: 'Rules' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('treeitem', { name: 'FAQ' })).toHaveAttribute(
      'aria-selected',
      'false',
    )
  })

  it('should emit the selection with a checked entry', async () => {
    const { onChange } = await renderTreeMenu()
    await userEvent.click(screen.getByText('General'))

    await userEvent.click(getCheckbox('FAQ'))

    expect(onChange).toHaveBeenLastCalledWith(['home', 'rules', 'faq'])
  })

  it('should emit the selection without an unchecked entry', async () => {
    const { onChange } = await renderTreeMenu()

    await userEvent.click(getCheckbox('Home'))

    expect(onChange).toHaveBeenLastCalledWith(['rules'])
  })

  it('should check all children of a checked group', async () => {
    const { onChange } = await renderTreeMenu([
      {
        id: 1,
        key: 'general',
        title: 'General',
        children: [
          { id: 2, key: 'rules', title: 'Rules' },
          { id: 3, key: 'faq', title: 'FAQ' },
        ],
      },
      { id: 4, key: 'home', title: 'Home' },
    ])
    await userEvent.click(screen.getByText('General'))

    await userEvent.click(getCheckbox('General'))

    expect(onChange).toHaveBeenLastCalledWith(['rules', 'faq'])
  })

  it('should emit the key of a checked entry with empty children', async () => {
    const { onChange } = await renderTreeMenu()

    await userEvent.click(getCheckbox('Empty'))

    expect(onChange).toHaveBeenLastCalledWith(['home', 'rules', 'empty'])
  })
})
