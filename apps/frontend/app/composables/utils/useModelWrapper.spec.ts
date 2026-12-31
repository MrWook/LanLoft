// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { render, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import useModelWrapper from './useModelWrapper'

const TextInput = defineComponent({
  props: {
    modelValue: { type: String, default: '' },
    title: { type: String, default: '' },
  },
  emits: ['update:modelValue', 'update:title'],
  setup(props) {
    const model = useModelWrapper<string>(props)
    const title = useModelWrapper<string>(props, 'title')
    return () => [
      h('input', {
        value: model.value,
        onInput: (event: Event) => {
          model.value = (event.target as HTMLInputElement).value
        },
      }),
      h('button', { onClick: () => (title.value = 'New title') }, title.value),
    ]
  },
})

describe('useModelWrapper', () => {
  it('should read the model from the props', () => {
    render(TextInput, { props: { modelValue: 'Hello', title: 'Old title' } })

    expect(screen.getByRole('textbox')).toHaveValue('Hello')
    expect(screen.getByRole('button')).toHaveTextContent('Old title')
  })

  it('should emit an update instead of changing the prop', async () => {
    const view = render(TextInput, { props: { modelValue: '' } })

    await userEvent.type(screen.getByRole('textbox'), 'a')

    expect(view.emitted('update:modelValue')).toEqual([['a']])
  })

  it('should emit the update of the named model', async () => {
    const view = render(TextInput)

    await userEvent.click(screen.getByRole('button'))

    expect(view.emitted('update:title')).toEqual([['New title']])
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
