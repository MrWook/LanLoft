// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { AdminSponsorEntry } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import SponsorsAdmin from './sponsors.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/utils/useApiCall')

const sponsors: AdminSponsorEntry[] = [
  {
    id: 1,
    name: 'Alpha',
    link: 'https://alpha.example',
    logoUrl: null,
    clicks: 12,
  },
  { id: 2, name: 'Beta', link: null, logoUrl: '/files/beta.png', clicks: 0 },
  { id: 3, name: 'Gamma', link: null, logoUrl: null, clicks: 3 },
]

let list: AdminSponsorEntry[]

const renderPage = () => renderAsyncComponent(SponsorsAdmin)

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))
const rowOf = (name: string) => {
  const row = table().getByText(name).closest('tr')
  if (!row) {
    throw new Error(`no row for ${name}`)
  }
  return within(row)
}
const orderCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter(([url]) => url === '/admin/sponsors/order')

describe('sponsors admin page', () => {
  beforeEach(() => {
    list = sponsors
    vi.mocked(useApiCall)
      .mockReset()
      .mockImplementation(async (url: string) => {
        if (url === '/admin/sponsors') {
          return { sponsors: list }
        }
        return true
      })
  })

  it('should set the page title', async () => {
    await renderPage()

    expect(pageTitle()).toBe('menu.admin.sponsorsAdmin')
  })

  it('should list the sponsors with their link and logo', async () => {
    await renderPage()

    expect(rowOf('Alpha').getByText('https://alpha.example')).toBeVisible()
    expect(rowOf('Beta').getByTestId('sponsor-logo')).toHaveAttribute(
      'src',
      'http://localhost:3000/public/files/beta.png',
    )
    expect(rowOf('Gamma').queryByTestId('sponsor-logo')).toBeNull()
  })

  it('should say a sponsor has no logo instead of leaving the cell empty', async () => {
    await renderPage()

    expect(
      rowOf('Gamma').getByTestId('sponsor-logo-missing'),
    ).toHaveTextContent('pages.sponsorsAdmin.noLogo')
    expect(rowOf('Beta').queryByTestId('sponsor-logo-missing')).toBeNull()
  })

  it('should show the clicks', async () => {
    await renderPage()

    expect(rowOf('Alpha').getByTestId('sponsor-clicks')).toHaveTextContent('12')
    expect(rowOf('Beta').getByTestId('sponsor-clicks')).toHaveTextContent('0')
    expect(rowOf('Gamma').getByTestId('sponsor-clicks')).toHaveTextContent('3')
  })

  it('should open the link in a new tab', async () => {
    await renderPage()

    const link = rowOf('Alpha').getByRole('link', {
      name: 'https://alpha.example',
    })
    expect(link).toHaveAttribute('href', 'https://alpha.example')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(rowOf('Beta').queryByTestId('sponsor-link')).toBeNull()
  })

  it('should say the list failed to load and retry', async () => {
    const isFailing = { value: true }
    vi.mocked(useApiCall).mockImplementation(async (url: string) => {
      if (url === '/admin/sponsors') {
        return isFailing.value ? null : { sponsors: list }
      }
      return true
    })
    await renderPage()

    expect(screen.queryByTestId('data-table')).toBeNull()
    isFailing.value = false
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('data-table')).toHaveTextContent('Alpha')
  })

  it('should show no action without a permission', async () => {
    await renderPage()

    expect(screen.queryByTestId('dialog-open-add')).toBeNull()
    expect(rowOf('Beta').queryAllByRole('button')).toEqual([])
  })

  it('should send every id in the new order when the second sponsor moves up', async () => {
    grantPermissions('sponsorsEdit')
    await renderPage()

    await userEvent.click(rowOf('Beta').getByTestId('sponsor-move-up'))
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledWith('/admin/sponsors/order', {
      method: 'put',
      body: { ids: [2, 1, 3] },
    })
  })

  it('should move the second sponsor down', async () => {
    grantPermissions('sponsorsEdit')
    await renderPage()

    await userEvent.click(rowOf('Beta').getByTestId('sponsor-move-down'))
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledWith('/admin/sponsors/order', {
      method: 'put',
      body: { ids: [1, 3, 2] },
    })
  })

  it('should not move the first sponsor up or the last one down', async () => {
    grantPermissions('sponsorsEdit')
    await renderPage()

    expect(rowOf('Alpha').getByTestId('sponsor-move-up')).toBeDisabled()
    expect(rowOf('Gamma').getByTestId('sponsor-move-down')).toBeDisabled()
    expect(orderCalls()).toHaveLength(0)
  })

  it('should reload the list after moving', async () => {
    grantPermissions('sponsorsEdit')
    await renderPage()
    const calls = () =>
      vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/admin/sponsors').length

    await userEvent.click(rowOf('Beta').getByTestId('sponsor-move-up'))
    await flushPromises()

    expect(calls()).toBe(2)
  })

  it('should show no delete button without sponsorsDelete', async () => {
    grantPermissions('sponsorsEdit')
    await renderPage()

    expect(
      rowOf('Beta').queryByRole('button', { name: 'removeNamed' }),
    ).toBeNull()
  })

  it('should delete a sponsor once confirmed', async () => {
    grantPermissions('sponsorsDelete')
    await renderPage()

    await userEvent.click(
      rowOf('Beta').getByRole('button', { name: 'removeNamed' }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledWith('/admin/sponsors/2', {
      method: 'delete',
    })
  })

  it('should offer to add a sponsor with sponsorsCreate', async () => {
    grantPermissions('sponsorsCreate')
    await renderPage()

    expect(screen.getByTestId('dialog-open-add')).toBeInTheDocument()
  })

  it('should reload the list on a live update', async () => {
    await renderPage()
    list = [sponsors[2]]

    publishLiveUpdate(LiveUpdateTopic.SPONSORS)

    await waitFor(() => {
      expect(table().queryByText('Alpha')).toBeNull()
    })
    expect(table().getByText('Gamma')).toBeVisible()
  })
})
