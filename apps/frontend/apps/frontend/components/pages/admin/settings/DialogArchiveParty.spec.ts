// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import download from '~/utils/download'
import { Language } from '~/types'
import DialogArchiveParty from './DialogArchiveParty.vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/download', () => ({ default: vi.fn() }))

const money = (outstanding: number, unpaidTotal: number) => ({
  itemTotals: [],
  revenue: [
    { paymentMethodId: 1, name: 'Cash', orders: 1, total: 500, unpaidTotal },
  ],
  balance: { topUps: 0, payouts: 0, spent: 0, outstanding },
})

const liveRecap = (outstanding = 0, unpaidTotal = 0) => ({
  recap: {
    attendees: { registered: 0, checkedIn: null },
    topGames: [],
    orders: { count: 0, topItems: [] },
    tournaments: [],
    polls: [],
    money: money(outstanding, unpaidTotal),
  },
})

const mockApi = ({
  live = liveRecap(),
  exportFails = false,
}: { live?: unknown; exportFails?: boolean } = {}) => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) => {
    if (url === '/general/parties/live') {
      return live
    }
    if (url === '/general/parties') {
      return { parties: [] }
    }
    if (url === '/admin/settings/export-database') {
      return exportFails ? null : new Blob(['dump'])
    }
    if (url === '/admin/parties/archive') {
      return { id: 7 }
    }
    return null
  })
}

const archiveCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter((c) => c[0] === '/admin/parties/archive')

const renderDialog = async () => {
  const { settings } = useSettings()
  settings.value.config = {
    lanPartyStart: new Date('2026-10-16T00:00:00Z'),
    lanPartyEnd: new Date('2026-10-18T00:00:00Z'),
    language: Language.EN,
    name: 'LanLoft',
    livestreamUrl: '',
    timeZone: 'Europe/Berlin',
    selfRegistration: false,
    selfRegistrationApproval: true,
    screenPanels: ['nowNext'],
    screenInterval: 20,
  }
  renderComponent(DialogArchiveParty, { props: { modelValue: true } })
  await screen.findByText('pages.settings.archive.title')
}

const submit = () =>
  screen.getByRole('button', { name: 'pages.settings.archive.submit' })

const typeName = async () => {
  await userEvent.type(
    screen.getByLabelText('pages.settings.archive.confirmLabel'),
    'LanLoft',
  )
}

describe('DialogArchiveParty', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('prefills the next name and dates from the current settings', async () => {
    mockApi()
    await renderDialog()

    expect(
      screen.getByLabelText('pages.settings.archive.nextName'),
    ).toHaveValue('LanLoft')
    expect(
      screen.getByLabelText('pages.settings.archive.nextStart'),
    ).toHaveValue('2026-10-16')
    expect(screen.getByLabelText('pages.settings.archive.nextEnd')).toHaveValue(
      '2026-10-18',
    )
  })

  it('the confirm button needs the party name typed in', async () => {
    mockApi()
    await renderDialog()
    expect(submit()).toBeDisabled()

    await typeName()

    await waitFor(() => {
      expect(submit()).toBeEnabled()
    })
  })

  it('exports first, then archives', async () => {
    mockApi()
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())

    await userEvent.click(submit())

    await waitFor(() => {
      expect(archiveCalls()).toHaveLength(1)
    })
    expect(download).toHaveBeenCalledWith(expect.any(Blob), 'dump.sql')
    const urls = vi.mocked(useApiCall).mock.calls.map((c) => c[0])
    expect(urls.indexOf('/admin/settings/export-database')).toBeLessThan(
      urls.indexOf('/admin/parties/archive'),
    )
    expect(archiveCalls()[0][1].body).toEqual({
      name: 'LanLoft',
      start: '2026-10-16',
      end: '2026-10-18',
      acceptOpenMoney: false,
    })
  })

  it('does not archive when the export failed', async () => {
    mockApi({ exportFails: true })
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())

    await userEvent.click(submit())

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/admin/settings/export-database',
        expect.anything(),
      )
    })
    // The failed export gives the button back, so the admin can try again.
    await waitFor(() => {
      expect(submit()).toBeEnabled()
    })
    expect(download).not.toHaveBeenCalled()
    expect(archiveCalls()).toHaveLength(0)
    expect(screen.getByTestId('archive-party-dialog')).toBeInTheDocument()
  })

  it('keeps the confirm button disabled while the running party has not loaded', async () => {
    // Without the recap the dialog cannot know whether money is still open.
    mockApi({ live: null })
    await renderDialog()
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/general/parties/live',
        expect.anything(),
      )
    })

    await typeName()

    expect(submit()).toBeDisabled()
  })

  it('shows the open money and needs the extra confirmation', async () => {
    mockApi({ live: liveRecap(1250, 300) })
    await renderDialog()
    await screen.findByText('pages.settings.archive.openMoneyTitle')
    await typeName()
    // The typed name alone is not enough while money is open.
    expect(submit()).toBeDisabled()

    await userEvent.click(
      screen.getByLabelText('pages.settings.archive.acceptOpenMoney'),
    )
    await waitFor(() => expect(submit()).toBeEnabled())
    await userEvent.click(submit())

    await waitFor(() => {
      expect(archiveCalls()).toHaveLength(1)
    })
    expect(archiveCalls()[0][1].body).toMatchObject({ acceptOpenMoney: true })
  })

  it('asks again with the confirmation when the server refuses open money the recap hid', async () => {
    // Without the order report the recap carries no money, so only the refusal tells of it.
    const { recap } = liveRecap()
    mockApi({ live: { recap: { ...recap, money: undefined } } })
    const mockedApi = vi.mocked(useApiCall)
    const answer = mockedApi.getMockImplementation()!
    mockedApi.mockImplementation(async (url, options, messagePath, onError) => {
      const body = options.body as { acceptOpenMoney?: boolean } | undefined
      if (url === '/admin/parties/archive' && !body?.acceptOpenMoney) {
        onError?.('partyOpenMoney')
        return null
      }
      return answer(url, options, messagePath, onError)
    })
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())
    expect(screen.queryByTestId('archive-open-money')).not.toBeInTheDocument()

    await userEvent.click(submit())

    await screen.findByTestId('archive-open-money-hidden')
    expect(submit()).toBeDisabled()
    await userEvent.click(
      screen.getByLabelText('pages.settings.archive.acceptOpenMoney'),
    )
    await waitFor(() => expect(submit()).toBeEnabled())
    await userEvent.click(submit())

    await waitFor(() => {
      expect(archiveCalls()).toHaveLength(2)
    })
    expect(archiveCalls()[1][1].body).toMatchObject({ acceptOpenMoney: true })
  })

  it('hides the open money section when nothing is open', async () => {
    mockApi()
    await renderDialog()
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/general/parties/live',
        expect.anything(),
      )
    })

    expect(
      screen.queryByText('pages.settings.archive.openMoneyTitle'),
    ).not.toBeInTheDocument()
  })
})
