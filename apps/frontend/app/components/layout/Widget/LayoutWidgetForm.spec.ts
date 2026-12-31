// @vitest-environment jsdom
import { h } from 'vue'
import { describe, expect, it } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { VTextField } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import LayoutWidgetForm from './LayoutWidgetForm.vue'

// A field that is only valid once something was typed into it
const requiredField = () =>
  h(VTextField, {
    label: 'Name',
    rules: [(value: string) => Boolean(value) || 'Required'],
  })

describe('LayoutWidgetForm', () => {
  it('should show the title and the form fields', () => {
    renderComponent(LayoutWidgetForm, {
      props: { title: 'Edit game' },
      slots: { default: '<input aria-label="Name" />' },
    })

    expect(screen.getByTestId('widget-header-text')).toHaveTextContent(
      'Edit game',
    )
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument()
  })

  it('should hide the buttons while the actions are disabled', () => {
    renderComponent(LayoutWidgetForm)

    expect(
      screen.queryByTestId('widget-content-action'),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('form.save')).not.toBeInTheDocument()
  })

  it('should show the default button texts', () => {
    renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true },
    })

    expect(screen.getByRole('button', { name: 'form.save' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'form.cancel' })).toBeVisible()
  })

  it('should show the given button texts', () => {
    renderComponent(LayoutWidgetForm, {
      props: {
        enableContentActions: true,
        btnPrimaryText: 'Submit',
        btnSecondaryText: 'Back',
      },
    })

    expect(screen.getByRole('button', { name: 'Submit' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Back' })).toBeVisible()
  })

  it.each([
    [true, true, ['form.cancel', 'form.save']],
    [true, false, ['form.save']],
    [false, true, ['form.cancel']],
    [false, false, []],
  ])(
    'should show the buttons for btnPrimaryShow %s and btnSecondaryShow %s',
    (btnPrimaryShow, btnSecondaryShow, buttons) => {
      renderComponent(LayoutWidgetForm, {
        props: { enableContentActions: true, btnPrimaryShow, btnSecondaryShow },
      })

      const actions = screen.getByTestId('widget-content-action')
      const shownButtons = [...actions.querySelectorAll('button')].map(
        (button) => button.textContent.trim(),
      )
      expect(shownButtons).toEqual(buttons)
    },
  )

  it('should emit secondary when the secondary button is clicked', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.cancel' }))

    expect(view.emitted('secondary')).toHaveLength(1)
  })

  it('should emit primary when the primary button is clicked on a valid form', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true },
      slots: { default: requiredField },
    })

    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Doom')
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    await waitFor(() => {
      expect(view.emitted('primary')).toHaveLength(1)
    })
  })

  it('should not emit primary and show the errors on an invalid form', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true },
      slots: { default: requiredField },
    })

    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(await screen.findByText('Required')).toBeInTheDocument()
    expect(view.emitted('primary')).toBeUndefined()
  })

  it('should emit primary when the form is submitted', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      slots: { default: requiredField },
    })
    const field = screen.getByRole('textbox', { name: 'Name' })

    await userEvent.type(field, 'Doom')
    await fireEvent.submit(field.closest('form')!)

    await waitFor(() => {
      expect(view.emitted('primary')).toHaveLength(1)
    })
  })

  it('should emit primary once when Enter is pressed in a field', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      slots: { default: requiredField },
    })

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Name' }),
      'Doom{Enter}',
    )
    await flushPromises()

    expect(view.emitted('primary')).toHaveLength(1)
  })

  // The parent can only set isLoading once primary was emitted, so the validation in between keeps out a second click.
  it('should emit primary once for a second click while the form validates', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true },
      slots: { default: requiredField },
    })
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Doom')
    const save = screen.getByRole('button', { name: 'form.save' })

    await fireEvent.click(save)
    await fireEvent.click(save)
    await flushPromises()

    expect(view.emitted('primary')).toHaveLength(1)

    await fireEvent.click(save)
    await flushPromises()
    expect(view.emitted('primary')).toHaveLength(2)
  })

  it('should disable the primary button while loading', () => {
    renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true, isLoading: true },
    })

    expect(screen.getByRole('button', { name: 'form.save' })).toBeDisabled()
  })

  it('should not emit primary when the form is submitted while loading', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { isLoading: true },
      slots: { default: requiredField },
    })
    const field = screen.getByRole('textbox', { name: 'Name' })

    await userEvent.type(field, 'Doom')
    await fireEvent.submit(field.closest('form')!)
    await flushPromises()

    expect(view.emitted('primary')).toBeUndefined()
  })

  it('should hide the header when it is disabled', () => {
    renderComponent(LayoutWidgetForm, {
      props: { title: 'Edit game', enableHeader: false },
    })

    expect(screen.queryByTestId('widget-header')).not.toBeInTheDocument()
  })

  it('should show the primary button as loading while loading', () => {
    renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true, isLoading: true },
    })

    expect(screen.getByRole('button', { name: 'form.save' })).toHaveClass(
      'v-btn--loading',
    )
  })

  it('should show the primary button in the given variant', () => {
    renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true, btnPrimaryVariant: 'flat' },
    })

    expect(screen.getByRole('button', { name: 'form.save' })).toHaveClass(
      'v-btn--variant-flat',
    )
  })

  it('should disable the primary button and ignore a submit while the primary is disabled', async () => {
    const view = renderComponent(LayoutWidgetForm, {
      props: { enableContentActions: true, isPrimaryDisabled: true },
      slots: { default: requiredField },
    })
    const field = screen.getByRole('textbox', { name: 'Name' })

    expect(screen.getByRole('button', { name: 'form.save' })).toBeDisabled()
    await userEvent.type(field, 'Doom{Enter}')
    await flushPromises()

    expect(view.emitted('primary')).toBeUndefined()
  })
})
