// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { FAQ_QUESTION_MAX_LENGTH } from '@repo/shared/src/api/markup/addFaqQuestion.schema'
import { HELP_DESK_REPLY_TEXT_MAX_LENGTH } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogFaqQuestion from './DialogFaqQuestion.vue'

vi.mock('~/composables/admin/useHelpDeskReplies', () => ({
  default: () => ({
    isAllowedToRead: { value: true },
    apiList: vi.fn().mockResolvedValue({
      language: 'de',
      replies: [
        {
          id: 1,
          language: 'de',
          title: 'Kabel',
          text: 'Check the cable',
          position: 0,
        },
      ],
    }),
  }),
}))

const labels = 'pages.helpDesk.faqDialog'

const renderDialog = (ticketText: string, claimer?: string) =>
  renderComponent(DialogFaqQuestion, {
    props: { modelValue: true, ticketText, claimer },
  })

const getQuestion = () => screen.getByLabelText(`${labels}.question`)
const getAnswer = () => screen.getByLabelText(`${labels}.answer`)
const submit = async () => {
  await userEvent.click(
    screen.getByRole('button', { name: 'pages.helpDesk.closeToFaq' }),
  )
  await flushPromises()
}

describe('DialogFaqQuestion', () => {
  // closing someone else's ticket from here ends their way to the seat as well, as the plain close dialog says
  it('names another helper who holds the ticket', () => {
    renderDialog('Beamer flackert', 'Bea')

    expect(screen.getByTestId('faq-question-claimer')).toHaveTextContent(
      'pages.helpDesk.claimedByOther',
    )
  })

  it('names no helper for an own or an open ticket', () => {
    renderDialog('Beamer flackert')

    expect(screen.queryByTestId('faq-question-claimer')).not.toBeInTheDocument()
  })

  it('prefills the question with the text of the ticket in one line', async () => {
    renderDialog('Kein\nInternet  am Platz')

    await screen.findByLabelText(`${labels}.question`)
    expect(getQuestion()).toHaveValue('Kein Internet am Platz')
  })

  it('cuts the prefilled question to the maximum length', async () => {
    renderDialog('a'.repeat(FAQ_QUESTION_MAX_LENGTH + 50))

    await screen.findByLabelText(`${labels}.question`)
    expect(getQuestion()).toHaveValue('a'.repeat(FAQ_QUESTION_MAX_LENGTH))
  })

  it('emits the question and the answer', async () => {
    const view = renderDialog('Kein Internet')
    await screen.findByLabelText(`${labels}.answer`)

    await userEvent.type(getAnswer(), 'Kabel prüfen')
    await submit()

    expect(view.emitted('save')).toEqual([
      [{ question: 'Kein Internet', answer: 'Kabel prüfen' }],
    ])
  })

  it('refuses an answer that would split the FAQ', async () => {
    const view = renderDialog('Kein Internet')
    await screen.findByLabelText(`${labels}.answer`)

    await userEvent.type(getAnswer(), 'x{Enter}## y')
    await submit()

    expect(screen.getByText(`${labels}.answerSplits`)).toBeInTheDocument()
    expect(view.emitted('save')).toBeUndefined()
  })

  it('refuses an answer of whitespace only', async () => {
    const view = renderDialog('Kein Internet')
    await screen.findByLabelText(`${labels}.answer`)

    await userEvent.type(getAnswer(), '   ')
    await submit()

    expect(screen.getByText('form.validation.required')).toBeInTheDocument()
    expect(view.emitted('save')).toBeUndefined()
  })

  it('does not cut a character in two when it cuts the prefilled question', async () => {
    renderDialog('😀'.repeat(FAQ_QUESTION_MAX_LENGTH + 5))

    await screen.findByLabelText(`${labels}.question`)
    expect(getQuestion()).toHaveValue('😀'.repeat(FAQ_QUESTION_MAX_LENGTH))
  })

  it('requires an answer', async () => {
    const view = renderDialog('Kein Internet')
    await screen.findByLabelText(`${labels}.answer`)

    await submit()

    expect(view.emitted('save')).toBeUndefined()
  })

  it('fills the answer from a saved reply', async () => {
    renderDialog('Kein Internet')

    await userEvent.click(
      await screen.findByLabelText('pages.helpDesk.replyPicker.label'),
    )
    await userEvent.click(await screen.findByText('Kabel'))

    expect(getAnswer()).toHaveValue('Check the cable')
  })

  // the answer goes to the close as well, which refuses more than the length of a saved answer
  it('limits the answer to what the close takes', () => {
    renderDialog('Kein Internet')

    expect(getAnswer()).toHaveAttribute(
      'maxlength',
      String(HELP_DESK_REPLY_TEXT_MAX_LENGTH),
    )
  })
})
