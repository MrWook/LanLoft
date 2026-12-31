// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useMarkup from '~/composables/pages/general/useMarkup'
import HelpDeskRequestForm from './HelpDeskRequestForm.vue'

vi.mock('~/composables/pages/general/useMarkup', () => ({ default: vi.fn() }))

const mockFaq = (apiDetail: ReturnType<typeof vi.fn>) => {
  vi.mocked(useMarkup).mockReturnValue({
    apiDetail,
  } as unknown as ReturnType<typeof useMarkup>)
}

const renderForm = (onSend = vi.fn().mockResolvedValue(true)) => {
  renderComponent(HelpDeskRequestForm, { props: { onSend } })
  return onSend
}

const faqContent =
  '# FAQ\n\n## Netzwerk\n\nBei Problemen mit dem WLAN fragt die Orga.\n\n## Essen\n\nPizza kommt um acht.\n'

describe('HelpDeskRequestForm', () => {
  beforeEach(() => {
    mockFaq(vi.fn().mockResolvedValue({ id: 1, content: faqContent }))
  })

  it('refuses a blank text', async () => {
    const onSend = renderForm()

    await userEvent.type(screen.getByLabelText(/form\.text/), '   ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await screen.findByText('pages.helpDesk.form.textRequired')
    expect(onSend).not.toHaveBeenCalled()
  })

  it('sends category and text', async () => {
    const onSend = renderForm()

    await userEvent.type(screen.getByLabelText(/form\.text/), ' No link ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith({
        category: HelpDeskCategory.HARDWARE,
        text: 'No link',
      })
    })
  })

  it('sends one ticket on a double click', async () => {
    let resolveSend: (isCreated: boolean) => void = () => undefined
    const onSend = renderForm(
      vi.fn(
        () =>
          // eslint-disable-next-line compat/compat
          new Promise<boolean>((resolve) => {
            resolveSend = resolve
          }),
      ),
    )
    await userEvent.type(screen.getByLabelText(/form\.text/), 'No link')

    await userEvent.dblClick(screen.getByTestId('help-desk-submit'))
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    resolveSend(true)

    await waitFor(() => {
      expect(screen.getByLabelText(/form\.text/)).toHaveValue('')
    })
    expect(onSend).toHaveBeenCalledOnce()
  })

  it('keeps the text when the ticket was refused', async () => {
    const onSend = renderForm(vi.fn().mockResolvedValue(false))

    await userEvent.type(screen.getByLabelText(/form\.text/), 'No link')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(screen.getByLabelText(/form\.text/)).toHaveValue('No link')
  })

  it('suggests the FAQ questions that match the text', async () => {
    renderForm()

    await userEvent.type(screen.getByLabelText(/form\.text/), 'Mein WLAN geht')

    const link = await screen.findByRole('link', { name: 'Netzwerk' })
    expect(link).toHaveAttribute('href', '/general/faq#netzwerk')
    expect(screen.queryByRole('link', { name: 'Essen' })).toBeNull()
    expect(screen.getByText('pages.helpDesk.faqMatches')).toBeInTheDocument()
  })

  it('loads the FAQ silently, so a missing one shows no error toast', async () => {
    const apiDetail = vi.fn().mockResolvedValue(null)
    mockFaq(apiDetail)
    renderForm()

    await waitFor(() => {
      expect(apiDetail).toHaveBeenCalledWith('faq', true)
    })
  })

  describe('without a FAQ', () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      mockFaq(vi.fn().mockResolvedValue(null))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('shows no suggestions and still submits', async () => {
      const onSend = renderForm()

      await userEvent.type(
        screen.getByLabelText(/form\.text/),
        'Mein WLAN geht',
      )
      await vi.advanceTimersByTimeAsync(400)
      await userEvent.click(screen.getByTestId('help-desk-submit'))

      expect(screen.queryByTestId('help-desk-faq-matches')).toBeNull()
      await waitFor(() => {
        expect(onSend).toHaveBeenCalledWith({
          category: HelpDeskCategory.HARDWARE,
          text: 'Mein WLAN geht',
        })
      })
    })
  })
})
