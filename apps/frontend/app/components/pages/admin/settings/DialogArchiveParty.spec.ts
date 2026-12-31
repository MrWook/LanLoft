// @vitest-environment jsdom
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import download from '~/utils/download'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { Language } from '~/types'
import grantPermissions from '~~/tests/utils/grantPermissions'
import DialogArchiveParty from './DialogArchiveParty.vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/download', () => ({ default: vi.fn() }))

const money = (outstanding: number, unpaidTotal: number, debt: number) => ({
  itemTotals: [],
  revenue: [
    { paymentMethodId: 1, name: 'Cash', orders: 1, total: 500, unpaidTotal },
  ],
  balance: { topUps: 0, payouts: 0, spent: 0, outstanding, debt },
})

const liveRecap = (outstanding = 0, unpaidTotal = 0, debt = 0) => ({
  recap: {
    attendees: { registered: 0, checkedIn: null },
    topGames: [],
    orders: { count: 0, topItems: [] },
    tournaments: [],
    polls: [],
    money: money(outstanding, unpaidTotal, debt),
  },
})

const LOAN = {
  id: 3,
  title: 'Network cable',
  owner: 'Anna',
  borrower: 'Ben',
  lentAt: '2026-10-17T10:00:00.000Z',
}

// The live recap and the loans are functions, so a spec can change what a reload answers.
const archiveResult: {
  carriedOver: { timetable: number; dutyShifts: number; dutySeries: number }
  leftOut: { kind: string; title: string; start: string; count: number }[]
} = {
  carriedOver: { timetable: 0, dutyShifts: 0, dutySeries: 0 },
  leftOut: [],
}

const mockApi = ({
  live = () => liveRecap(),
  loans = () => [],
  exportFails = false,
}: {
  live?: () => unknown
  loans?: () => unknown[]
  exportFails?: boolean
} = {}) => {
  vi.mocked(useApiCall).mockImplementation(async (url: string) => {
    if (url === '/general/parties/live') {
      return live()
    }
    if (url === '/admin/parties/open-loans') {
      return { loans: loans() }
    }
    if (url === '/general/parties') {
      return { parties: [] }
    }
    if (url === '/admin/settings/export-database') {
      return exportFails ? null : new Blob(['dump'])
    }
    if (url === '/admin/parties/archive') {
      return { id: 7, ...archiveResult }
    }
    return null
  })
}

const archiveCalls = () =>
  vi
    .mocked(useApiCall)
    .mock.calls.filter((c) => c[0] === '/admin/parties/archive')

// The next party's days start empty, so most specs fill them as the admin would.
const fillDates = async () => {
  await userEvent.type(
    screen.getByLabelText('pages.settings.archive.nextStart'),
    '2026-10-16',
  )
  await userEvent.type(
    screen.getByLabelText('pages.settings.archive.nextEnd'),
    '2026-10-18',
  )
}

const renderDialog = async ({ withDates = true } = {}) => {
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
    screenQrCorner: false,
    chatFeatureGroups: false,
    timetableShowTournaments: true,
    announcementsChatRoomId: '',
    homeSections: [...HOME_SECTIONS],
    quietHoursStart: '',
    quietHoursEnd: '',
    helpDeskReminderMinutes: 10,
    dutyReminderMinutes: 15,
    gameServerPollAgentToken: '',
    shopClosed: false,
    shopClosedReason: '',
    shopReopensAt: '',
    shopOpeningHours: '',
  }
  renderComponent(DialogArchiveParty, { props: { modelValue: true } })
  await screen.findByText('pages.settings.archive.title')
  if (withDates) {
    await fillDates()
  }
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
    archiveResult.carriedOver = { timetable: 0, dutyShifts: 0, dutySeries: 0 }
    archiveResult.leftOut = []
    grantPermissions('partiesArchive', 'settingsExportDatabase')
  })

  it('says the archive needs the permission to export and keeps it locked without it', async () => {
    grantPermissions('partiesArchive')
    mockApi()
    await renderDialog()
    await typeName()

    expect(screen.getByTestId('archive-export-needed')).toHaveTextContent(
      'pages.settings.archive.exportNeeded',
    )
    expect(submit()).toBeDisabled()
  })

  it('shows no export hint with the permission to export', async () => {
    mockApi()
    await renderDialog()

    expect(screen.queryByTestId('archive-export-needed')).toBeNull()
  })

  it('prefills the next name but leaves the days of the next party empty', async () => {
    mockApi()
    await renderDialog({ withDates: false })

    expect(
      screen.getByLabelText('pages.settings.archive.nextName'),
    ).toHaveValue('LanLoft')
    expect(
      screen.getByLabelText('pages.settings.archive.nextStart'),
    ).toHaveValue('')
    expect(screen.getByLabelText('pages.settings.archive.nextEnd')).toHaveValue(
      '',
    )
  })

  it('keeps the confirm button disabled until the days of the next party are set', async () => {
    mockApi()
    await renderDialog({ withDates: false })
    await typeName()

    expect(submit()).toBeDisabled()

    await fillDates()

    await waitFor(() => {
      expect(submit()).toBeEnabled()
    })
  })

  it('lists what the archive deletes and says what stays', async () => {
    mockApi()
    await renderDialog()

    const items = within(screen.getByTestId('archive-deleted')).getAllByRole(
      'listitem',
    )
    expect(items.map((item) => item.textContent.trim())).toContain(
      'pages.settings.archive.deleted.tournaments',
    )
    expect(items).toHaveLength(14)
    expect(screen.getByTestId('archive-warning')).toHaveTextContent(
      'pages.settings.archive.kept',
    )
  })

  it('names the field of the confirmation and tells what to type as its hint', async () => {
    mockApi()
    await renderDialog()

    expect(
      screen.getByLabelText('pages.settings.archive.confirmLabel'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('pages.settings.archive.confirm'),
    ).toBeInTheDocument()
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

  it('says that the timetable and the duty rota carry over', async () => {
    mockApi()
    await renderDialog()

    expect(screen.getByTestId('archive-carry-over-hint')).toHaveTextContent(
      'pages.settings.archive.carryOverHint',
    )
  })

  it('shows the carried counts and the left-out entries after the archive', async () => {
    mockApi()
    archiveResult.carriedOver = { timetable: 12, dutyShifts: 8, dutySeries: 1 }
    archiveResult.leftOut = [
      {
        kind: 'timetable',
        title: 'Teardown',
        start: '2026-10-19T16:00:00.000Z',
        count: 1,
      },
    ]
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())

    await userEvent.click(submit())

    expect(
      await screen.findByTestId('archive-carried-timetable'),
    ).toHaveTextContent('12')
    expect(screen.getByTestId('archive-carried-dutyShifts')).toHaveTextContent(
      '8',
    )
    expect(screen.getByTestId('archive-carried-dutySeries')).toHaveTextContent(
      '1',
    )
    const leftOut = screen.getByTestId('archive-left-out')
    expect(leftOut).toHaveTextContent('Teardown')
    expect(leftOut).toHaveTextContent('dateDayTime 2026-10-19T16:00:00.000Z')
    // The dialog stays open until the admin closes it.
    expect(screen.getByTestId('archive-party-dialog')).toBeInTheDocument()
    expect(screen.queryByTestId('archive-carry-over-hint')).toBeNull()
  })

  it('names the kind of each left-out entry and lists a series per cut shift count', async () => {
    mockApi()
    archiveResult.leftOut = [
      {
        kind: 'dutyShift',
        title: 'Door',
        start: '2026-10-19T08:00:00.000Z',
        count: 1,
      },
      {
        kind: 'dutySeries',
        title: 'Bar',
        start: '2026-10-19T10:00:00.000Z',
        count: 1,
      },
      {
        kind: 'dutySeries',
        title: 'Night',
        start: '2026-10-19T12:00:00.000Z',
        count: 2,
      },
    ]
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())

    await userEvent.click(submit())

    const items = within(await screen.findByTestId('archive-left-out'))
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(items).toHaveLength(3)
    expect(items[0]).toContain('pages.settings.archive.leftOut.dutyShift')
    expect(items[1]).toContain('pages.settings.archive.leftOut.dutySeries')
    expect(items[2]).toContain('pages.settings.archive.leftOut.dutySeries')
    expect(items[2]).toContain('Night')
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
    expect(download).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.stringMatching(/^lanloft-\d{4}-\d{2}-\d{2}\.sql$/),
    )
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
    mockApi({ live: () => null })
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
    mockApi({ live: () => liveRecap(1250, 300) })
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

  // A host below 0 after a canceled food run owes money, which the archive must not drop silently
  it('shows a debt as open money even when nobody holds a balance', async () => {
    mockApi({ live: () => liveRecap(0, 0, 2200) })
    await renderDialog()

    const alert = await screen.findByTestId('archive-open-money')
    expect(alert).toHaveTextContent('pages.settings.archive.debt: currency 22')
    await typeName()
    expect(submit()).toBeDisabled()
  })

  // An open order may be paid or charged already while the revenue counts only the done ones
  it('shows the items of open orders as open money', async () => {
    const { recap } = liveRecap()
    mockApi({
      live: () => ({
        recap: {
          ...recap,
          money: {
            ...recap.money,
            itemTotals: [
              { itemId: 1, name: 'Cola', ordered: 2, ready: 1, done: 4 },
            ],
          },
        },
      }),
    })
    await renderDialog()

    const alert = await screen.findByTestId('archive-open-money')
    expect(alert).toHaveTextContent('pages.settings.archive.openOrders: 3')
    await typeName()
    expect(submit()).toBeDisabled()
  })

  it('leaves the debt out of the open money while nobody owes anything', async () => {
    mockApi({ live: () => liveRecap(1250) })
    await renderDialog()

    const alert = await screen.findByTestId('archive-open-money')
    expect(alert).not.toHaveTextContent('pages.settings.archive.debt')
  })

  it('asks again with the confirmation when the server refuses open money the recap hid', async () => {
    // Without the order report the recap carries no money, so only the refusal tells of it.
    const { recap } = liveRecap()
    mockApi({ live: () => ({ recap: { ...recap, money: undefined } }) })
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

  it('accepts a party of one day, which ends the day it starts', async () => {
    mockApi()
    await renderDialog()
    const end = screen.getByLabelText('pages.settings.archive.nextEnd')
    await userEvent.clear(end)
    await userEvent.type(end, '2026-10-16')
    await typeName()

    await waitFor(() => expect(submit()).toBeEnabled())
    expect(
      screen.queryByText('pages.settings.archive.endNotBeforeStart'),
    ).not.toBeInTheDocument()
  })

  it('refuses an end before the start', async () => {
    mockApi()
    await renderDialog()
    const end = screen.getByLabelText('pages.settings.archive.nextEnd')
    await userEvent.clear(end)
    await userEvent.type(end, '2026-10-15')
    await typeName()

    await screen.findByText('pages.settings.archive.endNotBeforeStart')
    expect(submit()).toBeDisabled()
  })

  it('lists the things that are still lent', async () => {
    mockApi({ loans: () => [LOAN] })
    await renderDialog()

    const alert = await screen.findByTestId('archive-open-loans')
    expect(alert).toHaveTextContent('pages.settings.archive.openLoanEntry')
  })

  it('hides the loans when nothing is lent', async () => {
    mockApi()
    await renderDialog()
    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/admin/parties/open-loans',
        expect.anything(),
      )
    })

    expect(screen.queryByTestId('archive-open-loans')).not.toBeInTheDocument()
  })

  it('follows money and loans that change while it is open', async () => {
    let outstanding = 0
    let loans: unknown[] = []
    mockApi({ live: () => liveRecap(outstanding), loans: () => loans })
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())

    outstanding = 800
    loans = [LOAN]
    publishLiveUpdate(LiveUpdateTopic.ORDERS)

    await screen.findByTestId('archive-open-money')
    await screen.findByTestId('archive-open-loans')
    // The money that turned up needs the extra confirmation as well.
    expect(submit()).toBeDisabled()
  })

  it('shows the amounts afresh when the server refuses money the recap missed', async () => {
    let outstanding = 0
    mockApi({ live: () => liveRecap(outstanding) })
    const mockedApi = vi.mocked(useApiCall)
    const answer = mockedApi.getMockImplementation()!
    mockedApi.mockImplementation(async (url, options, messagePath, onError) => {
      const body = options.body as { acceptOpenMoney?: boolean } | undefined
      if (url === '/admin/parties/archive' && !body?.acceptOpenMoney) {
        // Someone topped up between the last reload and the archive.
        outstanding = 1500
        onError?.('partyOpenMoney')
        return null
      }
      return answer(url, options, messagePath, onError)
    })
    await renderDialog()
    await typeName()
    await waitFor(() => expect(submit()).toBeEnabled())
    const liveCalls = () =>
      mockedApi.mock.calls.filter((c) => c[0] === '/general/parties/live')
        .length
    const before = liveCalls()

    await userEvent.click(submit())

    await waitFor(() => {
      expect(liveCalls()).toBeGreaterThan(before)
    })
    const alert = await screen.findByTestId('archive-open-money')
    await waitFor(() => {
      expect(alert).toHaveTextContent('15')
    })
  })
})
