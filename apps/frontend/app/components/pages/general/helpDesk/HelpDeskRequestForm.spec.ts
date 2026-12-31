// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  HELP_DESK_IMAGE_MAX_BYTES,
  HelpDeskCategory,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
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

const pickCategory = async (category: HelpDeskCategory) => {
  await userEvent.click(screen.getByLabelText('pages.helpDesk.form.category'))
  await userEvent.click(
    await screen.findByRole('option', {
      name: `pages.helpDesk.categories.${category}`,
    }),
  )
}

const faqContent =
  '# FAQ\n\n## Netzwerk\n\nBei Problemen mit dem WLAN fragt die Orga.\n\n## Essen\n\nPizza kommt um acht.\n'

describe('HelpDeskRequestForm', () => {
  beforeEach(() => {
    // jsdom has no object URLs
    URL.createObjectURL = vi.fn(() => 'blob:preview')
    URL.revokeObjectURL = vi.fn()
    mockFaq(vi.fn().mockResolvedValue({ id: 1, content: faqContent }))
  })

  it('refuses a blank text', async () => {
    const onSend = renderForm()

    await userEvent.type(screen.getByLabelText(/form\.text/), '   ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await screen.findByText('pages.helpDesk.form.textRequired')
    expect(onSend).not.toHaveBeenCalled()
  })

  it('refuses a request without a category', async () => {
    const onSend = renderForm()

    await userEvent.type(screen.getByLabelText(/form\.text/), 'No link')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await screen.findByText('pages.helpDesk.form.categoryRequired')
    expect(onSend).not.toHaveBeenCalled()
  })

  it('sends category and text', async () => {
    const onSend = renderForm()

    await pickCategory(HelpDeskCategory.NETWORK)
    await userEvent.type(screen.getByLabelText(/form\.text/), ' No link ')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith(
        { category: HelpDeskCategory.NETWORK, text: 'No link' },
        null,
      )
    })
  })

  it('sends a request without a picture', async () => {
    const onSend = renderForm()

    await pickCategory(HelpDeskCategory.HARDWARE)
    await userEvent.type(screen.getByLabelText(/form\.text/), 'Dark')
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(onSend.mock.calls[0]?.[1]).toBeNull()
    expect(screen.queryByTestId('help-desk-image-preview')).toBeNull()
  })

  it('sends the picture as multipart', async () => {
    const onSend = renderForm()
    const picture = new File(['x'], 'seat.png', { type: 'image/png' })

    await pickCategory(HelpDeskCategory.HARDWARE)
    await userEvent.type(screen.getByLabelText(/form\.text/), 'Dark')
    await userEvent.upload(screen.getByTestId('help-desk-image-input'), picture)
    await userEvent.click(screen.getByTestId('help-desk-submit'))

    await waitFor(() => {
      expect(onSend).toHaveBeenCalledWith(
        { category: HelpDeskCategory.HARDWARE, text: 'Dark' },
        picture,
      )
    })
  })

  it('refuses a picture of another type without sending it', async () => {
    const onSend = renderForm()
    const picture = new File(['x'], 'seat.gif', { type: 'image/gif' })

    await userEvent.upload(screen.getByTestId('help-desk-image-input'), picture)

    expect(
      await screen.findByTestId('help-desk-image-error'),
    ).toHaveTextContent('fetch.errors.orderImageType')
    expect(screen.queryByTestId('help-desk-image-preview')).toBeNull()
    await pickCategory(HelpDeskCategory.HARDWARE)
    await userEvent.type(screen.getByLabelText(/form\.text/), 'Dark')
    await userEvent.click(screen.getByTestId('help-desk-submit'))
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(onSend.mock.calls[0]?.[1]).toBeNull()
  })

  it('refuses a picture over the limit without sending it', async () => {
    const onSend = renderForm()
    const picture = new File(['x'], 'seat.png', { type: 'image/png' })
    Object.defineProperty(picture, 'size', {
      value: HELP_DESK_IMAGE_MAX_BYTES + 1,
    })

    await userEvent.upload(screen.getByTestId('help-desk-image-input'), picture)

    expect(
      await screen.findByTestId('help-desk-image-error'),
    ).toHaveTextContent('fetch.errors.helpDeskImageTooLarge')
    expect(screen.queryByTestId('help-desk-image-preview')).toBeNull()
    await pickCategory(HelpDeskCategory.HARDWARE)
    await userEvent.type(screen.getByLabelText(/form\.text/), 'Dark')
    await userEvent.click(screen.getByTestId('help-desk-submit'))
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(onSend.mock.calls[0]?.[1]).toBeNull()
  })

  it('previews and removes the picture', async () => {
    const onSend = renderForm()
    const picture = new File(['x'], 'seat.png', { type: 'image/png' })

    await userEvent.upload(screen.getByTestId('help-desk-image-input'), picture)
    expect(
      await screen.findByTestId('help-desk-image-preview'),
    ).toHaveAttribute('src', 'blob:preview')

    await userEvent.click(screen.getByTestId('help-desk-image-remove'))
    expect(screen.queryByTestId('help-desk-image-preview')).toBeNull()

    await pickCategory(HelpDeskCategory.HARDWARE)
    await userEvent.type(screen.getByLabelText(/form\.text/), 'Dark')
    await userEvent.click(screen.getByTestId('help-desk-submit'))
    await waitFor(() => {
      expect(onSend).toHaveBeenCalledOnce()
    })
    expect(onSend.mock.calls[0]?.[1]).toBeNull()
  })

  it('sends one ticket on a double click', async () => {
    let resolveSend: (isCreated: boolean) => void = () => undefined
    const onSend = renderForm(
      vi.fn(
        () =>
          new Promise<boolean>((resolve) => {
            resolveSend = resolve
          }),
      ),
    )
    await pickCategory(HelpDeskCategory.HARDWARE)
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

    await pickCategory(HelpDeskCategory.HARDWARE)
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
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener')
    expect(screen.queryByRole('link', { name: 'Essen' })).toBeNull()
    expect(screen.getByText('pages.helpDesk.faqMatches')).toBeInTheDocument()
  })

  it('loads the FAQ silently, so a missing one shows no error toast', async () => {
    const apiDetail = vi.fn().mockResolvedValue(null)
    mockFaq(apiDetail)
    renderForm()

    await waitFor(() => {
      expect(apiDetail).toHaveBeenCalledWith('faq', expect.any(Function))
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

      await pickCategory(HelpDeskCategory.HARDWARE)
      await userEvent.type(
        screen.getByLabelText(/form\.text/),
        'Mein WLAN geht',
      )
      await vi.advanceTimersByTimeAsync(400)
      await userEvent.click(screen.getByTestId('help-desk-submit'))

      expect(screen.queryByTestId('help-desk-faq-matches')).toBeNull()
      await waitFor(() => {
        expect(onSend).toHaveBeenCalledWith(
          { category: HelpDeskCategory.HARDWARE, text: 'Mein WLAN geht' },
          null,
        )
      })
    })
  })
})
