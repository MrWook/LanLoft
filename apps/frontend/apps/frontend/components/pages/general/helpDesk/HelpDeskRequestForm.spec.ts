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

const faqContent =
  '# FAQ\n\n## Netzwerk\n\nBei Problemen mit dem WLAN fragt die Orga.\n\n## Essen\n\nPizza kommt um acht.\n'

describe('HelpDeskRequestForm', () => {
  beforeEach(() => {
    mockFaq(vi.fn().mockResolvedValue({ id: 1, content: faqContent }))
  })

  it('refuses a blank text', async () => {
    const view = renderComponent(HelpDeskRequestForm)

    await userEvent.type(screen.getByLabelText(/form\.text/), '   ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await screen.findByText('pages.helpDesk.form.textRequired')
    expect(view.emitted().submit).toBeUndefined()
  })

  it('emits category and text', async () => {
    const view = renderComponent(HelpDeskRequestForm)

    await userEvent.type(screen.getByLabelText(/form\.text/), ' No link ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(view.emitted().submit).toEqual([
        [{ category: HelpDeskCategory.HARDWARE, text: 'No link' }],
      ])
    })
  })

  it('suggests the FAQ questions that match the text', async () => {
    renderComponent(HelpDeskRequestForm)

    await userEvent.type(screen.getByLabelText(/form\.text/), 'Mein WLAN geht')

    const link = await screen.findByRole('link', { name: 'Netzwerk' })
    expect(link).toHaveAttribute('href', '/general/faq#netzwerk')
    expect(screen.queryByRole('link', { name: 'Essen' })).toBeNull()
    expect(screen.getByText('pages.helpDesk.faqMatches')).toBeInTheDocument()
  })

  it('loads the FAQ silently, so a missing one shows no error toast', async () => {
    const apiDetail = vi.fn().mockResolvedValue(null)
    mockFaq(apiDetail)
    renderComponent(HelpDeskRequestForm)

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
      const view = renderComponent(HelpDeskRequestForm)

      await userEvent.type(
        screen.getByLabelText(/form\.text/),
        'Mein WLAN geht',
      )
      await vi.advanceTimersByTimeAsync(400)
      await userEvent.click(screen.getByTestId('help-desk-submit'))

      expect(screen.queryByTestId('help-desk-faq-matches')).toBeNull()
      await waitFor(() => {
        expect(view.emitted().submit).toEqual([
          [{ category: HelpDeskCategory.HARDWARE, text: 'Mein WLAN geht' }],
        ])
      })
    })
  })
})
