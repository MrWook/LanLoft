// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { FAQ_QUESTION_MAX_LENGTH } from '@repo/shared/src/api/markup/addFaqQuestion.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogFaqQuestion from './DialogFaqQuestion.vue'

const labels = 'pages.helpDesk.faqDialog'

const renderDialog = (ticketText: string) =>
  renderComponent(DialogFaqQuestion, {
    props: { modelValue: true, ticketText },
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
})
