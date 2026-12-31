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
    expect(screen.getByText('dialog.confirm.irreversible')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.delete' }),
    ).toBeInTheDocument()
  })

  it('should name the entry that is deleted', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 1 }, itemName: 'Counter-Strike' },
    })

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Counter-Strike',
    })
    expect(screen.queryByText('dialog.confirm.text')).not.toBeInTheDocument()
  })

  it('should cut a long name', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 1 }, itemName: 'a'.repeat(100) },
    })

    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: `${'a'.repeat(79)}…`,
    })
  })

  it('should be narrower than the window, it only holds a question', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 1 } },
    })

    const widget = await screen.findByTestId('layout-widget')
    expect(widget.closest('.v-overlay__content')).toHaveStyle({
      maxWidth: '560px',
    })
  })

  it('should colour the delete button as destructive', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 1 } },
    })

    expect(
      await screen.findByRole('button', { name: 'form.delete' }),
    ).toHaveClass('text-error')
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
    expect(
      screen.queryByText('dialog.confirm.irreversible'),
    ).not.toBeInTheDocument()
  })

  it('should keep the note that it cannot be undone next to a text of its own when asked to', async () => {
    renderComponent(DialogConfirm, {
      props: {
        modelValue: true,
        data: null,
        text: 'Merge these two games?',
        irreversible: true,
      },
    })

    expect(
      await screen.findByText('dialog.confirm.irreversible'),
    ).toBeInTheDocument()
  })

  it('should show what the slot lists below the text', async () => {
    renderComponent(DialogConfirm, {
      props: { modelValue: true, data: null, text: 'They lose their seat:' },
      slots: { default: '<ul><li>anna · 4</li></ul>' },
    })

    expect(await screen.findByText('They lose their seat:')).toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveTextContent('anna · 4')
  })

  it('should colour the confirm button as given', async () => {
    renderComponent(DialogConfirm, {
      props: {
        modelValue: true,
        data: { id: 1 },
        confirmText: 'Merge',
        confirmColor: 'primary',
      },
    })

    const button = await screen.findByRole('button', { name: 'Merge' })
    expect(button).toHaveClass('text-primary')
    expect(button).not.toHaveClass('text-error')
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

  it('should confirm once on a double click and again after it opened again', async () => {
    const data = { id: 7 }
    const view = renderComponent(DialogConfirm, {
      props: { modelValue: true, data },
    })
    const button = await screen.findByRole('button', { name: 'form.delete' })

    await userEvent.dblClick(button)
    expect(view.emitted('confirm')).toEqual([[data]])

    await view.rerender({ modelValue: false, data })
    await view.rerender({ modelValue: true, data })
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    expect(view.emitted('confirm')).toEqual([[data], [data]])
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

  it('should name the way out as given', async () => {
    const view = renderComponent(DialogConfirm, {
      props: { modelValue: true, data: { id: 7 }, cancelText: 'Keep order' },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'Keep order' }),
    )

    expect(
      screen.queryByRole('button', { name: 'form.cancel' }),
    ).not.toBeInTheDocument()
    expect(view.emitted('confirm')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })
})
