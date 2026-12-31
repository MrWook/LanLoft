// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiPencil } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import ButtonEdit from './ButtonEdit.vue'

describe('ButtonEdit', () => {
  it('should show a pencil icon', () => {
    renderComponent(ButtonEdit)

    const button = screen.getByTestId('button-edit')
    expect(button.querySelector(`path[d="${mdiPencil}"]`)).not.toBeNull()
  })

  it('should be named for screen readers', () => {
    renderComponent(ButtonEdit)

    expect(screen.getByRole('button', { name: 'edit' })).toBeInTheDocument()
  })

  it('should emit click with the click event', async () => {
    const view = renderComponent(ButtonEdit)

    await userEvent.click(screen.getByTestId('button-edit'))

    expect(view.emitted('click')).toHaveLength(1)
    expect(view.emitted('click')[0]).toEqual([expect.any(MouseEvent)])
  })
})
