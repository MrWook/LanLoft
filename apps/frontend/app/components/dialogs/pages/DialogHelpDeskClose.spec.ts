// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogHelpDeskClose from './DialogHelpDeskClose.vue'

const { apiList, isAllowedToRead } = vi.hoisted(() => ({
  apiList: vi.fn(),
  isAllowedToRead: { value: true },
}))
vi.mock('~/composables/admin/useHelpDeskReplies', () => ({
  default: () => ({ apiList, isAllowedToRead }),
}))

const replies = [
  {
    id: 1,
    language: 'de',
    title: 'Kabel',
    text: 'Check the cable',
    position: 0,
  },
  { id: 2, language: 'de', title: 'Neustart', text: 'Restart it', position: 1 },
]

const renderDialog = (claimer?: string) =>
  renderComponent(DialogHelpDeskClose, {
    props: { modelValue: true, claimer },
  })

const getAnswer = () =>
  screen.getByLabelText('pages.helpDesk.closeDialog.answer')
const pick = async (title: string) => {
  await userEvent.click(
    await screen.findByLabelText('pages.helpDesk.replyPicker.label'),
  )
  await userEvent.click(await screen.findByText(title))
}
const submit = async () => {
  await userEvent.click(
    screen.getByRole('button', { name: 'pages.helpDesk.close' }),
  )
}

describe('DialogHelpDeskClose', () => {
  beforeEach(() => {
    apiList.mockReset()
    isAllowedToRead.value = true
    apiList.mockResolvedValue({ language: 'de', replies })
  })

  it('loads the saved answers of the party language when it opens', async () => {
    renderDialog()

    await waitFor(() => {
      expect(apiList).toHaveBeenCalledWith('de')
    })
  })

  it('does not load the saved answers without the permission to read them', async () => {
    isAllowedToRead.value = false
    renderDialog()
    await screen.findByLabelText('pages.helpDesk.closeDialog.answer')

    expect(apiList).not.toHaveBeenCalled()
    expect(
      screen.queryByTestId('help-desk-reply-picker'),
    ).not.toBeInTheDocument()
  })

  it('fills the answer from a saved reply', async () => {
    renderDialog()

    await pick('Kabel')

    expect(getAnswer()).toHaveValue('Check the cable')
  })

  it('keeps the answer editable', async () => {
    const view = renderDialog()
    await pick('Kabel')

    await userEvent.type(getAnswer(), ' twice')
    await submit()

    expect(view.emitted('save')).toEqual([['Check the cable twice']])
  })

  it('offers no select without a saved answer', async () => {
    apiList.mockResolvedValue({ language: 'de', replies: [] })
    renderDialog()
    await screen.findByLabelText('pages.helpDesk.closeDialog.answer')

    expect(
      screen.queryByTestId('help-desk-reply-picker'),
    ).not.toBeInTheDocument()
  })

  it('closes without an answer when the field stays empty', async () => {
    const view = renderDialog()
    await screen.findByLabelText('pages.helpDesk.closeDialog.answer')

    await submit()

    expect(view.emitted('save')).toEqual([[undefined]])
  })

  it('names another helper who holds the ticket', async () => {
    renderDialog('Barney')

    expect(
      await screen.findByTestId('help-desk-close-claimer'),
    ).toHaveTextContent('pages.helpDesk.claimedByOther')
  })
})
