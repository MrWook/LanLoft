// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import DialogFeedback from './DialogFeedback.vue'

vi.mock('~/composables/utils/useApiCall')

const openDialog = async () => {
  await userEvent.click(
    screen.getByRole('button', { name: /feedback.feedback/ }),
  )
  await screen.findByText('feedback.title')
}

// the star buttons of one scale, the first one is one star
const stars = (scale: string) =>
  within(
    screen.getByRole('group', { name: `feedback.scales.${scale}` }),
  ).getAllByRole('button')

describe('DialogFeedback', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should keep the text in the button, so it names the button on phones too, where it is only read out', () => {
    renderComponent(DialogFeedback)

    expect(
      screen.getByRole('button', { name: 'feedback.feedback' }),
    ).toContainElement(screen.getByTestId('feedback-button-text'))
  })

  it('should open the dialog through its button', async () => {
    renderComponent(DialogFeedback)
    expect(screen.queryByText('feedback.title')).not.toBeInTheDocument()

    await openDialog()

    expect(screen.getByLabelText('feedback.username')).toHaveValue('')
    expect(screen.getByLabelText('feedback.feedback')).toHaveValue('')
  })

  it('should fill in the name of a logged-in user', async () => {
    useUser().user.value.username = 'gordon'
    renderComponent(DialogFeedback)

    await openDialog()

    expect(screen.getByLabelText('feedback.username')).toHaveValue('gordon')
  })

  it('should disable send without text and ratings', async () => {
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.type(screen.getByLabelText('feedback.username'), 'Gordon')
    // whitespace is no text
    await userEvent.type(screen.getByLabelText('feedback.feedback'), '   ')

    expect(screen.getByRole('button', { name: 'form.submit' })).toBeDisabled()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should send only ratings', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.click(stars('food')[3])
    await userEvent.click(stars('overall')[4])
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/feedback',
      {
        method: 'post',
        body: { username: '', ratings: { food: 4, overall: 5 } },
      },
      'feedback',
    )
  })

  it('should clear a rating', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    renderComponent(DialogFeedback)
    await openDialog()
    const submit = screen.getByRole('button', { name: 'form.submit' })

    await userEvent.click(stars('network')[1])
    expect(submit).toBeEnabled()
    // the same star again takes the rating back
    await userEvent.click(stars('network')[1])

    expect(submit).toBeDisabled()
  })

  it('should send the text with the ratings', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.type(screen.getByLabelText('feedback.feedback'), 'Nice')
    await userEvent.click(stars('organisation')[0])
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/feedback',
      {
        method: 'post',
        body: { username: '', feedback: 'Nice', ratings: { organisation: 1 } },
      },
      'feedback',
    )
  })

  it('should send the feedback, close and reset the form', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.type(screen.getByLabelText('feedback.username'), 'Gordon')
    await userEvent.type(
      screen.getByLabelText('feedback.feedback'),
      'More pizza please',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/feedback',
      {
        method: 'post',
        body: { username: 'Gordon', feedback: 'More pizza please' },
      },
      'feedback',
    )
    await waitFor(() => {
      expect(screen.getByText('feedback.title')).not.toBeVisible()
    })

    await openDialog()
    expect(screen.getByLabelText('feedback.username')).toHaveValue('')
    expect(screen.getByLabelText('feedback.feedback')).toHaveValue('')
  })

  it('should send one feedback for a double click', async () => {
    const answer = Promise.withResolvers<true>()
    vi.mocked(useApiCall).mockReturnValue(answer.promise)
    renderComponent(DialogFeedback)
    await openDialog()
    await userEvent.type(screen.getByLabelText('feedback.feedback'), 'Nice')
    const submit = screen.getByRole('button', { name: 'form.submit' })

    await userEvent.click(submit)
    await userEvent.click(submit)
    answer.resolve(true)

    await waitFor(() => {
      expect(screen.getByText('feedback.title')).not.toBeVisible()
    })
    expect(useApiCall).toHaveBeenCalledOnce()
  })

  it('should keep the dialog and the input when sending fails', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.type(
      screen.getByLabelText('feedback.feedback'),
      'More pizza please',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(useApiCall).toHaveBeenCalledOnce()
    expect(screen.getByText('feedback.title')).toBeVisible()
    expect(screen.getByLabelText('feedback.feedback')).toHaveValue(
      'More pizza please',
    )
  })
})
