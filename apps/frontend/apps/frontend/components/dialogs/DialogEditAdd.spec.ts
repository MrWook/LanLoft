// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { screen } from '@testing-library/vue'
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
    [false, 'form.submit', 'save'],
    [true, 'form.edit', 'edit'],
  ] as const)(
    'should use %s for isEdit with the %s button emitting %s',
    async (isEdit, buttonName, event) => {
      const view = renderComponent(DialogEditAdd, {
        props: { modelValue: true, title: 'Rule', isEdit },
      })

      await userEvent.click(
        await screen.findByRole('button', { name: buttonName }),
      )

      expect(view.emitted(event)).toHaveLength(1)
      expect(view.emitted(event === 'save' ? 'edit' : 'save')).toBeUndefined()
    },
  )

  it('should not submit while the content is invalid', async () => {
    const view = renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule' },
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
    expect(view.emitted('save')).toBeUndefined()
  })

  it('should close on cancel', async () => {
    const view = renderComponent(DialogEditAdd, {
      props: { modelValue: true, title: 'Rule' },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(view.emitted('update:modelValue')).toEqual([[false]])
    expect(view.emitted('save')).toBeUndefined()
  })
})
