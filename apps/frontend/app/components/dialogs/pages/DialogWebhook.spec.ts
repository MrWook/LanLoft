// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  WebhookEventKind,
  WebhookFormat,
  type WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import DialogWebhook from './DialogWebhook.vue'

vi.mock('~/composables/utils/useApiCall')

const discord: WebhookItem = {
  id: 4,
  name: 'Discord #news',
  urlHint: 'https://discord.com/…AbCd',
  format: WebhookFormat.DISCORD,
  events: [WebhookEventKind.ANNOUNCEMENT],
  isActive: true,
  failedCount: 0,
}

const renderDialog = (data: WebhookItem | null) => {
  const listeners = {
    'onSaved': vi.fn(),
    'onUpdate:modelValue': vi.fn(),
  }
  renderComponent(DialogWebhook, {
    props: { modelValue: true, data, ...listeners },
  })
  return listeners
}

const nameField = async () =>
  await screen.findByLabelText('pages.settings.webhooks.dialog.name')
const urlField = () =>
  screen.getByLabelText('pages.settings.webhooks.dialog.url')

const sentCall = () => vi.mocked(useApiCall).mock.lastCall

describe('DialogWebhook', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset().mockResolvedValue({ id: 4 })
  })

  it('creates a webhook with its events', async () => {
    const { onSaved, 'onUpdate:modelValue': onClose } = renderDialog(null)

    await userEvent.type(await nameField(), 'Discord #news')
    await userEvent.type(urlField(), 'https://discord.com/api/webhooks/1/AbCd')
    await userEvent.click(
      screen.getByLabelText('pages.settings.webhooks.dialog.format'),
    )
    await userEvent.click(
      await screen.findByRole('option', {
        name: 'pages.settings.webhooks.formats.discord',
      }),
    )
    // both events are ticked for a new webhook
    await userEvent.click(
      screen.getByLabelText('pages.settings.webhooks.events.announcement'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled()
    })
    expect(sentCall()).toEqual([
      '/admin/settings/webhooks',
      {
        method: 'post',
        body: {
          name: 'Discord #news',
          url: 'https://discord.com/api/webhooks/1/AbCd',
          format: WebhookFormat.DISCORD,
          events: [WebhookEventKind.TOURNAMENT_FINISHED],
          isActive: true,
        },
      },
      'pages.settings.webhooks.messages.save',
      expect.any(Function),
    ])
    expect(onClose).toHaveBeenCalledWith(false)
  })

  it('refuses a webhook without an event', async () => {
    renderDialog(null)

    await userEvent.type(await nameField(), 'Discord #news')
    await userEvent.type(urlField(), 'https://discord.com/api/webhooks/1/AbCd')
    await userEvent.click(
      screen.getByLabelText('pages.settings.webhooks.events.announcement'),
    )
    await userEvent.click(
      screen.getByLabelText(
        'pages.settings.webhooks.events.tournamentFinished',
      ),
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('pages.settings.webhooks.dialog.eventsRequired'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('refuses a url without https', async () => {
    renderDialog(null)

    await userEvent.type(await nameField(), 'Receiver')
    await userEvent.type(urlField(), 'http://example.com/hook')
    await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

    expect(
      await screen.findByText('fetch.errors.webhookUrlNotHttps'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('keeps the url when left empty on edit', async () => {
    const { onSaved } = renderDialog(discord)

    expect(await nameField()).toHaveValue('Discord #news')
    expect(urlField()).toHaveValue('')
    expect(urlField()).toHaveAttribute('placeholder', discord.urlHint)
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled()
    })
    expect(sentCall()).toEqual([
      '/admin/settings/webhooks/4',
      {
        method: 'put',
        body: {
          name: 'Discord #news',
          format: WebhookFormat.DISCORD,
          events: [WebhookEventKind.ANNOUNCEMENT],
          isActive: true,
        },
      },
      'pages.settings.webhooks.messages.save',
      expect.any(Function),
    ])
  })

  it('sends a new url on edit', async () => {
    renderDialog(discord)

    await userEvent.type(await nameField(), '!')
    await userEvent.type(urlField(), 'https://discord.com/api/webhooks/2/EfGh')
    await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalled()
    })
    expect(sentCall()![1].body).toMatchObject({
      name: 'Discord #news!',
      url: 'https://discord.com/api/webhooks/2/EfGh',
    })
  })

  it.each(['webhookUrlNotPublic', 'webhookUrlCredentials'])(
    'shows the error %s under the url',
    async (code) => {
      vi.mocked(useApiCall).mockImplementation(
        (_url, _options, _messagePath, onError) => {
          onError?.(code)
          return Promise.resolve(null)
        },
      )
      const { onSaved, 'onUpdate:modelValue': onClose } = renderDialog(null)

      await userEvent.type(await nameField(), 'Printer')
      await userEvent.type(urlField(), 'https://printer.lan/hook')
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      expect(
        await screen.findByText(`fetch.errors.${code}`),
      ).toBeInTheDocument()
      expect(onSaved).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalledWith(false)
    },
  )
})
