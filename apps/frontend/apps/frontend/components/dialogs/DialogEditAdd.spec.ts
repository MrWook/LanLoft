// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { VTextField } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogEditAdd from './DialogEditAdd.vue'

describe('DialogEditAdd', () => {
  it('should show the title and the content', async () => {
    renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Add rule' },
      slots: { default: () => 'Rule form' },
    })

    expect(await screen.findByText('Add rule')).toBeInTheDocument()
    expect(screen.getByText('Rule form')).toBeInTheDocument()
  })

  it('should show the edit title while editing', async () => {
    renderComponent(DialogEditAdd, {
      props: {
        modelValue: true,
        title: 'Add rule',
        editTitle: 'Edit rule',
        isEdit: true,
      },
    })

    expect(await screen.findByText('Edit rule')).toBeInTheDocument()
    expect(screen.queryByText('Add rule')).not.toBeInTheDocument()
  })

  it.each([
    [false, 'Edit rule'],
    [true, undefined],
  ])(
    'should show the title with isEdit %s and the edit title %s',
    async (isEdit, editTitle) => {
      renderComponent(DialogEditAdd, {
        props: { modelValue: true, title: 'Add rule', editTitle, isEdit },
      })

      expect(await screen.findByText('Add rule')).toBeInTheDocument()
    },
  )

  it.each([
    [false, 'form.submit', 'onSave'],
    [true, 'form.edit', 'onEdit'],
  ] as const)(
    'should use %s for isEdit with the %s button calling %s',
    async (isEdit, buttonName, handler) => {
      const onSave = vi.fn()
      const onEdit = vi.fn()
      renderComponent(DialogEditAdd, {
        props: { modelValue: true, title: 'Rule', isEdit, onSave, onEdit },
      })

      await userEvent.click(
        await screen.findByRole('button', { name: buttonName }),
      )

      const handlers = { onSave, onEdit }
      expect(handlers[handler]).toHaveBeenCalledOnce()
      expect(
        handlers[handler === 'onSave' ? 'onEdit' : 'onSave'],
      ).not.toHaveBeenCalled()
    },
  )

  it('should call the handler once until it settled', async () => {
    let finish: () => void = () => undefined
    const onSave = vi.fn(
      () =>
        // eslint-disable-next-line compat/compat
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule', onSave },
    })
    const button = await screen.findByRole('button', { name: 'form.submit' })

    await userEvent.click(button)
    await userEvent.click(button)
    expect(onSave).toHaveBeenCalledOnce()
    expect(button).toBeDisabled()

    finish()
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
    await userEvent.click(button)
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('should take a save again after the handler failed', async () => {
    const onSave = vi.fn().mockRejectedValueOnce(new Error('refused'))
    // the dialog passes the failure on, so it reaches the app's error handler, which Nuxt sets in the app
    const errorHandler = vi.fn()
    renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule', onSave },
      global: { config: { errorHandler } },
    })
    const button = await screen.findByRole('button', { name: 'form.submit' })

    await userEvent.click(button)
    await waitFor(() => {
      expect(button).toBeEnabled()
    })
    await userEvent.click(button)

    expect(onSave).toHaveBeenCalledTimes(2)
    expect(errorHandler).toHaveBeenCalledWith(
      new Error('refused'),
      expect.anything(),
      expect.anything(),
    )
  })

  it('should not submit while the content is invalid', async () => {
    const onSave = vi.fn()
    renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule', onSave },
      slots: {
        default: () =>
          h(VTextField, {
            label: 'Text',
            rules: [(value: string) => Boolean(value) || 'Text is missing'],
          }),
      },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findByText('Text is missing')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('should close on cancel', async () => {
    const onSave = vi.fn()
    const view = renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule', onSave },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(onSave).not.toHaveBeenCalled()
  })
})
