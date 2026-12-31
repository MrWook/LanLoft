// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import useApiCall from '~/composables/utils/useApiCall'
import renderComponent from '~~/tests/utils/renderComponent'
import FormTextArea from './FormTextArea.vue'

vi.mock('~/composables/utils/useApiCall', () => ({ default: vi.fn() }))

const pasteFile = async (
  textarea: HTMLTextAreaElement,
  files: File[],
  cursor: [number, number],
) => {
  textarea.setSelectionRange(...cursor)
  await fireEvent.paste(textarea, {
    clipboardData: { files, getData: () => '' },
  })
}

describe('FormTextArea', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should show the value', () => {
    renderComponent(FormTextArea, { props: { modelValue: 'Hello' } })

    expect(screen.getByRole('textbox')).toHaveValue('Hello')
  })

  it('should emit the typed text', async () => {
    const view = renderComponent(FormTextArea, {
      props: { modelValue: '' },
    })

    await userEvent.type(screen.getByRole('textbox'), 'Hi')

    expect(view.emitted('update:modelValue').at(-1)).toEqual(['Hi'])
  })

  it('should pass attributes on to the textarea', () => {
    renderComponent(FormTextArea, {
      props: { modelValue: '' },
      attrs: { label: 'Feedback', name: 'feedback' },
    })

    expect(screen.getByRole('textbox', { name: 'Feedback' })).toHaveAttribute(
      'name',
      'feedback',
    )
  })

  it('should upload a pasted image and insert it at the cursor', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ filename: 'map.png' })
    const view = renderComponent(FormTextArea, {
      props: { modelValue: 'Look here' },
    })
    const image = new File(['image'], 'map.png', { type: 'image/png' })

    await pasteFile(screen.getByRole('textbox'), [image], [5, 9])

    await waitFor(() => {
      expect(view.emitted('update:modelValue')).toEqual([
        ['Look ![map.png](http://localhost:3000/public/markup/map.png)'],
      ])
    })
    expect(useApiCall).toHaveBeenCalledWith('/markup/file', {
      method: 'post',
      body: expect.any(FormData),
    })
    const { body } = vi.mocked(useApiCall).mock.calls[0][1]
    expect((body as FormData).get('file')).toBe(image)
  })

  it('should keep the text when the upload fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const view = renderComponent(FormTextArea, {
      props: { modelValue: 'Look here' },
    })

    await pasteFile(
      screen.getByRole('textbox'),
      [new File(['image'], 'map.png', { type: 'image/png' })],
      [5, 5],
    )

    await flushPromises()

    expect(useApiCall).toHaveBeenCalled()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('should not upload anything when pasting text', async () => {
    const view = renderComponent(FormTextArea, {
      props: { modelValue: 'Look here' },
    })

    await pasteFile(screen.getByRole('textbox'), [], [5, 5])
    await flushPromises()

    expect(useApiCall).not.toHaveBeenCalled()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
