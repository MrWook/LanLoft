// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  WebhookEventKind,
  WebhookFormat,
  type FailedWebhookDelivery,
  type TestWebhookResponse,
  type WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import SettingsWebhooks from './SettingsWebhooks.vue'

vi.mock('~/composables/utils/useApiCall')

const discord: WebhookItem = {
  id: 4,
  name: 'Discord #news',
  urlHint: 'https://discord.com/…AbCd',
  format: WebhookFormat.DISCORD,
  events: [WebhookEventKind.ANNOUNCEMENT, WebhookEventKind.TOURNAMENT_FINISHED],
  isActive: true,
  failedCount: 2,
}

const failed: FailedWebhookDelivery[] = [
  {
    id: 11,
    event: WebhookEventKind.TOURNAMENT_FINISHED,
    lastError: 'HTTP 500',
    createdAt: '2026-10-17T20:00:00.000Z',
  },
]

// Answers the routes of the webhooks by url and method, and null for anything else.
const answer = (
  overrides: {
    list?: WebhookItem[]
    test?: TestWebhookResponse
  } = {},
) => {
  vi.mocked(useApiCall).mockImplementation((url, options) => {
    const method = options.method ?? 'get'
    if (url === '/admin/settings/webhooks' && method === 'get') {
      return Promise.resolve(overrides.list ?? [discord])
    }
    if (url === '/admin/settings/webhooks/4/failed' && method === 'get') {
      return Promise.resolve(failed)
    }
    if (url === '/admin/settings/webhooks/4/test') {
      return Promise.resolve(
        overrides.test ?? { outcome: 'answered', status: 204 },
      )
    }
    if (method === 'delete') {
      return Promise.resolve(true)
    }
    return Promise.resolve(null)
  })
}

const renderList = async () => {
  renderComponent(SettingsWebhooks)
  return await screen.findByTestId('webhook-4')
}

describe('SettingsWebhooks', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    answer()
  })

  it('shows the masked url and the failed count', async () => {
    grantPermissions('settingsWebhooksList')
    const row = await renderList()

    expect(row).toHaveTextContent('Discord #news')
    expect(row).toHaveTextContent('https://discord.com/…AbCd')
    expect(within(row).getByTestId('webhook-failed-4')).toHaveTextContent('2')
  })

  it('shows no failed count while every delivery went through', async () => {
    grantPermissions('settingsWebhooksList')
    answer({ list: [{ ...discord, failedCount: 0 }] })
    await renderList()

    expect(screen.queryByTestId('webhook-failed-4')).not.toBeInTheDocument()
  })

  it('marks an inactive webhook', async () => {
    grantPermissions('settingsWebhooksList')
    answer({ list: [{ ...discord, isActive: false }] })
    const row = await renderList()

    expect(row).toHaveTextContent('pages.settings.webhooks.inactive')
  })

  it('says so when there is no webhook', async () => {
    grantPermissions('settingsWebhooksList')
    answer({ list: [] })
    renderComponent(SettingsWebhooks)

    expect(await screen.findByTestId('webhooks-empty')).toBeInTheDocument()
  })

  it('offers no changes without the permission to edit', async () => {
    grantPermissions('settingsWebhooksList')
    await renderList()

    expect(
      screen.queryByRole('button', { name: 'pages.settings.webhooks.add' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('webhook-test-4')).not.toBeInTheDocument()
  })

  it('lists and clears the failed deliveries', async () => {
    grantPermissions('settingsWebhooksList', 'settingsWebhooksEdit')
    await renderList()

    await userEvent.click(screen.getByTestId('webhook-failed-4'))

    const list = await screen.findByTestId('webhook-failed-list-4')
    expect(list).toHaveTextContent(
      'pages.settings.webhooks.events.tournamentFinished',
    )
    expect(list).toHaveTextContent('HTTP 500')

    answer({ list: [{ ...discord, failedCount: 0 }] })
    await userEvent.click(
      within(list).getByRole('button', {
        name: 'pages.settings.webhooks.clearFailed',
      }),
    )

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/settings/webhooks/4/failed',
      { method: 'delete' },
      'pages.settings.webhooks.messages.clearFailed',
    )
    await waitFor(() => {
      expect(screen.queryByTestId('webhook-failed-4')).not.toBeInTheDocument()
    })
    expect(
      screen.queryByTestId('webhook-failed-list-4'),
    ).not.toBeInTheDocument()
  })

  it('sends a test and shows the status', async () => {
    grantPermissions('settingsWebhooksList', 'settingsWebhooksEdit')
    await renderList()

    await userEvent.click(screen.getByTestId('webhook-test-4'))

    const result = await screen.findByTestId('webhook-test-result-4')
    expect(result).toHaveTextContent('pages.settings.webhooks.testAnswered')
    expect(result).toHaveTextContent('HTTP 204')
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/settings/webhooks/4/test',
      { method: 'post' },
      'pages.settings.webhooks.messages.test',
    )
  })

  it('shows why a test failed', async () => {
    grantPermissions('settingsWebhooksList', 'settingsWebhooksEdit')
    answer({ test: { outcome: 'failed', error: 'timeout' } })
    await renderList()

    await userEvent.click(screen.getByTestId('webhook-test-4'))

    const result = await screen.findByTestId('webhook-test-result-4')
    expect(result).toHaveTextContent('pages.settings.webhooks.testFailed')
    expect(result).toHaveTextContent('timeout')
  })

  it('deletes a webhook after asking', async () => {
    grantPermissions('settingsWebhooksList', 'settingsWebhooksEdit')
    await renderList()

    answer({ list: [] })
    await userEvent.click(screen.getByRole('button', { name: 'removeNamed' }))
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/settings/webhooks/4',
      { method: 'delete' },
      'pages.settings.webhooks.messages.remove',
    )
    expect(await screen.findByTestId('webhooks-empty')).toBeInTheDocument()
  })
})
