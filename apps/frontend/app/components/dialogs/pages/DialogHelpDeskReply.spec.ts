// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogHelpDeskReply from './DialogHelpDeskReply.vue'

const { apiCreate, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiUpdate: vi.fn(),
}))
vi.mock('~/composables/admin/useHelpDeskReplies', () => ({
  default: () => ({ apiCreate, apiUpdate }),
}))

const reply = {
  id: 4,
  language: 'en',
  title: 'Cable',
  text: 'Check the cable',
  position: 0,
} as const

describe('DialogHelpDeskReply', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiUpdate.mockReset()
  })

  it('requires a title and a text', async () => {
    renderComponent(DialogHelpDeskReply, {
      props: { modelValue: true, language: 'en' },
    })

    await userEvent.click(
      await screen.findByRole('button', { name: 'form.submit' }),
    )

    expect(await screen.findAllByText('form.validation.required')).toHaveLength(
      2,
    )
    expect(apiCreate).not.toHaveBeenCalled()
  })

  it('creates the saved answer in the language of the list and closes', async () => {
    apiCreate.mockResolvedValue({ ...reply, id: 9 })
    const view = renderComponent(DialogHelpDeskReply, {
      props: { modelValue: true, language: 'en' },
    })

    await userEvent.type(
      await screen.findByLabelText('pages.helpDeskReplies.dialog.title'),
      'Cable',
    )
    await userEvent.type(
      screen.getByLabelText('pages.helpDeskReplies.dialog.text'),
      'Check it',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(apiCreate).toHaveBeenCalledWith({
      language: 'en',
      title: 'Cable',
      text: 'Check it',
    })
    expect(view.emitted('save')).toHaveLength(1)
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('stays open when saving fails', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogHelpDeskReply, {
      props: { modelValue: true, language: 'en' },
    })

    await userEvent.type(
      await screen.findByLabelText('pages.helpDeskReplies.dialog.title'),
      'Cable',
    )
    await userEvent.type(
      screen.getByLabelText('pages.helpDeskReplies.dialog.text'),
      'Check it',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })

  it('prefills the form and sends the title and the text on an edit', async () => {
    apiUpdate.mockResolvedValue(true)
    const view = renderComponent(DialogHelpDeskReply, {
      props: { modelValue: true, language: 'en', data: reply },
    })

    const text = await screen.findByLabelText(
      'pages.helpDeskReplies.dialog.text',
    )
    expect(text).toHaveValue('Check the cable')
    await userEvent.type(text, '!')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    expect(apiUpdate).toHaveBeenCalledWith(4, {
      title: 'Cable',
      text: 'Check the cable!',
    })
    expect(view.emitted('edit')).toHaveLength(1)
  })
})
