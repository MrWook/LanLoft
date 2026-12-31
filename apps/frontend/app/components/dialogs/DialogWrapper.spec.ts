// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { screen, waitFor } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import userEvent from '@testing-library/user-event'
import { VBtn, VTextField } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogWrapper from './DialogWrapper.vue'

describe('DialogWrapper', () => {
  it('should not show the content while closed', () => {
    renderComponent(DialogWrapper, {
      props: { modelValue: false, title: 'Dialog title' },
      slots: { default: () => 'Dialog content' },
    })

    expect(screen.queryByText('Dialog content')).not.toBeInTheDocument()
  })

  it('should open through the activator', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: false },
      slots: {
        activator: (props: Record<string, unknown>) =>
          h(VBtn, props, () => 'Open'),
      },
    })

    await userEvent.click(screen.getByRole('button', { name: 'Open' }))

    expect(view.emitted('update:modelValue')).toEqual([[true]])
  })

  // Vuetify focuses the dialog once it has opened, so a field takes the focus after that. Test Utils stubs the
  // transition, whose end the dialog waits for, so the spec runs it.
  it('should tell once it has opened', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title' },
      global: { stubs: { transition: false } },
    })

    await screen.findByText('Dialog title')
    await waitFor(() => {
      expect(view.emitted('opened')).toHaveLength(1)
    })
  })

  it('should not tell while it is closed', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: false, title: 'Dialog title' },
      global: { stubs: { transition: false } },
    })
    await flushPromises()

    expect(view.emitted('opened')).toBeUndefined()
  })

  it('should be narrower than a large window', async () => {
    renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title' },
    })

    const title = await screen.findByText('Dialog title')
    expect(title.closest('.v-overlay__content')).toHaveStyle({
      maxWidth: '640px',
    })
  })

  it('should scroll its content and keep the title and the buttons in view', async () => {
    renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title' },
    })

    const title = await screen.findByText('Dialog title')
    expect(title.closest('.v-dialog')).toHaveClass('v-dialog--scrollable')
  })

  it('should take the given width', async () => {
    renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title', maxWidth: 400 },
    })

    const title = await screen.findByText('Dialog title')
    expect(title.closest('.v-overlay__content')).toHaveStyle({
      maxWidth: '400px',
    })
  })

  it('should show the title, the content and the default buttons', async () => {
    renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title' },
      slots: { default: () => 'Dialog content' },
    })

    expect(await screen.findByText('Dialog title')).toBeInTheDocument()
    expect(screen.getByText('Dialog content')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.save' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'form.cancel' }),
    ).toBeInTheDocument()
  })

  it('should show custom button texts', async () => {
    renderComponent(DialogWrapper, {
      props: {
        modelValue: true,
        btnPrimaryText: 'Do it',
        btnSecondaryText: 'Leave it',
      },
    })

    expect(
      await screen.findByRole('button', { name: 'Do it' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Leave it' })).toBeInTheDocument()
  })

  it.each([
    ['btnPrimaryShow', 'form.save'],
    ['btnSecondaryShow', 'form.cancel'],
  ])('should hide the button when %s is false', async (prop, name) => {
    renderComponent(DialogWrapper, {
      props: { modelValue: true, title: 'Dialog title', [prop]: false },
    })

    await screen.findByText('Dialog title')
    expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('should emit save on the primary button', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.save' }),
    )

    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should not emit save while the content is invalid', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true },
      slots: {
        default: () =>
          h(VTextField, {
            label: 'Name',
            rules: [(value: string) => Boolean(value) || 'Name is missing'],
          }),
      },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.save' }),
    )

    expect(await screen.findByText('Name is missing')).toBeInTheDocument()
    expect(view.emitted('save')).toBeUndefined()
  })

  it('should not emit save while loading', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true, isLoading: true },
    })

    const saveButton = await screen.findByRole('button', { name: 'form.save' })
    expect(saveButton).toBeDisabled()
    await userEvent.click(saveButton, { pointerEventsCheck: 0 })

    expect(view.emitted('save')).toBeUndefined()
  })

  it('should disable save without a spinner while the primary is disabled', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true, isPrimaryDisabled: true },
    })

    const saveButton = await screen.findByRole('button', { name: 'form.save' })
    expect(saveButton).toBeDisabled()
    expect(saveButton).not.toHaveClass('v-btn--loading')
    await userEvent.click(saveButton, { pointerEventsCheck: 0 })

    expect(view.emitted('save')).toBeUndefined()
  })

  it('should close on the secondary button', async () => {
    const view = renderComponent(DialogWrapper, {
      props: { modelValue: true },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(view.emitted('save')).toBeUndefined()
  })

  it.each([
    [false, [[false]]],
    [true, undefined],
  ])(
    'should handle escape when persistent is %s',
    async (persistent, expected) => {
      const view = renderComponent(DialogWrapper, {
        props: { modelValue: true, title: 'Dialog title', persistent },
      })
      await screen.findByText('Dialog title')

      await userEvent.keyboard('{Escape}')

      expect(view.emitted('update:modelValue')).toEqual(expected)
    },
  )
})
