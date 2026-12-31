// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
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

  it('should require the feedback', async () => {
    renderComponent(DialogFeedback)
    await openDialog()

    await userEvent.type(screen.getByLabelText('feedback.username'), 'Gordon')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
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
