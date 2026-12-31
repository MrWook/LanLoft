// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogConfirm from './DialogConfirm.vue'

describe('DialogConfirm', () => {
  it('should ask for a deletion by default', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 1 } },
    })

    expect(await screen.findByText('dialog.confirm.header')).toBeInTheDocument()
    expect(screen.getByText('dialog.confirm.text')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.delete' }),
    ).toBeInTheDocument()
  })

  it('should show the given texts', async () => {
    renderComponent(DialogConfirm, {
      props: {
        modelValue: true,
        data: { id: 1 },
        title: 'Merge games',
        text: 'Merge these two games?',
        confirmText: 'Merge',
      },
    })

    expect(await screen.findByText('Merge games')).toBeInTheDocument()
    expect(screen.getByText('Merge these two games?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Merge' })).toBeInTheDocument()
    expect(screen.queryByText('dialog.confirm.header')).not.toBeInTheDocument()
  })

  it('should emit the data on confirm and close', async () => {
    const data = { id: 7, name: 'Rule' }
    const view = renderComponent(DialogConfirm, {
      props: { modelValue: true, data },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect(view.emitted('confirm')).toEqual([[data]])
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('should close without confirming on cancel', async () => {
    const view = renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 7 } },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(view.emitted('confirm')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })
})
