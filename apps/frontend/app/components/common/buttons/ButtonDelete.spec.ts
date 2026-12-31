// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiDeleteOutline } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import ButtonDelete from './ButtonDelete.vue'

describe('ButtonDelete', () => {
  it('should show a trash can icon', () => {
    renderComponent(ButtonDelete)

    const button = screen.getByTestId('button-delete')
    expect(button.querySelector(`path[d="${mdiDeleteOutline}"]`)).not.toBeNull()
  })

  it('should be named for screen readers', () => {
    renderComponent(ButtonDelete)

    expect(screen.getByRole('button', { name: 'remove' })).toBeInTheDocument()
  })

  it('should name the entry it is about', () => {
    renderComponent(ButtonDelete, {
      props: { label: 'Water' },
      global: { mocks: { $t: translateWithParams } },
    })

    expect(
      screen.getByRole('button', { name: 'removeNamed {"name":"Water"}' }),
    ).toBeInTheDocument()
  })

  // A rule or an announcement names its row by its whole text, which would make a label too long to listen to.
  it('should cut a long entry name', () => {
    renderComponent(ButtonDelete, {
      props: { label: 'a'.repeat(300) },
      global: { mocks: { $t: translateWithParams } },
    })

    expect(
      screen.getByRole('button', {
        name: translateWithParams('removeNamed', {
          name: `${'a'.repeat(79)}…`,
        }),
      }),
    ).toBeInTheDocument()
  })

  it('should emit click with the click event', async () => {
    const view = renderComponent(ButtonDelete)

    await userEvent.click(screen.getByTestId('button-delete'))

    expect(view.emitted('click')).toHaveLength(1)
    expect(view.emitted('click')[0]).toEqual([expect.any(MouseEvent)])
  })
})
