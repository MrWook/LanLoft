// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { ListScheduledAnnouncementsPayloadSchema } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import ScheduledAnnouncements from './ScheduledAnnouncements.vue'

vi.mock('~/composables/pages/general/useAnnouncements', () => ({
  default: vi.fn(),
}))

const entries: ListScheduledAnnouncementsPayloadSchema = [
  {
    id: 4,
    message: 'Essen im Saal',
    sendAt: '2019-11-22T18:00:00.000Z',
    createdBy: 'anna',
    takeoverSeconds: null,
    repeatEveryHours: null,
    repeatUntil: null,
    missedAt: null,
    isTargeted: true,
    targets: [
      { kind: AnnouncementTargetKind.SEATING_PLAN, id: 8, name: 'Main hall' },
      { kind: AnnouncementTargetKind.USER, id: 3, name: 'gordon' },
    ],
  },
  {
    id: 5,
    message: 'Finale gleich',
    sendAt: '2019-11-22T20:00:00.000Z',
    createdBy: null,
    takeoverSeconds: null,
    repeatEveryHours: null,
    repeatUntil: null,
    missedAt: null,
    isTargeted: false,
    targets: [],
  },
  {
    id: 6,
    message: 'Turnier vorbei',
    sendAt: '2019-11-22T21:00:00.000Z',
    createdBy: 'anna',
    takeoverSeconds: null,
    repeatEveryHours: null,
    repeatUntil: null,
    missedAt: null,
    isTargeted: true,
    targets: [],
  },
]

const mockAnnouncements = (
  isAllowedToDeleteScheduled: boolean,
  isAllowedToEditScheduled = false,
) => {
  const $announcements = {
    apiScheduledDelete: vi.fn().mockResolvedValue({}),
    apiScheduledSend: vi.fn().mockResolvedValue({ id: 9 }),
    isAllowedToDeleteScheduled: computed(() => isAllowedToDeleteScheduled),
    isAllowedToEditScheduled: computed(() => isAllowedToEditScheduled),
  }
  vi.mocked(useAnnouncements).mockReturnValue(
    $announcements as unknown as ReturnType<typeof useAnnouncements>,
  )
  return $announcements
}

const table = () => within(screen.getByTestId('data-table'))

describe('ScheduledAnnouncements', () => {
  it('shows the rhythm of a repeating announcement', () => {
    mockAnnouncements(false)

    renderComponent(ScheduledAnnouncements, {
      props: {
        items: [
          { ...entries[0], repeatEveryHours: 24 },
          { ...entries[1], repeatEveryHours: 3 },
          entries[2],
        ],
      },
    })

    const rhythms = table().getAllByTestId('scheduled-repeat')
    expect(rhythms.map((rhythm) => rhythm.textContent.trim())).toEqual([
      'pages.announcementsAdmin.repeatDaily',
      'pages.announcementsAdmin.repeatHours',
    ])
  })

  it('marks an announcement the scheduler missed, and only that one', () => {
    mockAnnouncements(false)

    renderComponent(ScheduledAnnouncements, {
      props: {
        items: [
          { ...entries[0], missedAt: '2019-11-22T18:00:00.000Z' },
          entries[1],
          entries[2],
        ],
      },
    })

    const missed = table().getAllByTestId('scheduled-missed')
    expect(missed).toHaveLength(1)
    expect(missed[0].textContent.trim()).toBe('pages.announcementsAdmin.missed')
    expect(missed[0].closest('tr')?.textContent).toContain(entries[0].message)
  })

  it('should show a row per pending announcement with time, text, targets and author', () => {
    mockAnnouncements(false)

    renderComponent(ScheduledAnnouncements, { props: { items: entries } })

    const rows = screen.getAllByRole<HTMLTableRowElement>('row').slice(1)
    expect(
      rows.map((row) =>
        Array.from(row.cells)
          .slice(0, 4)
          .map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      [
        'dateDayTime 2019-11-22T18:00:00.000Z',
        'Essen im Saal',
        // the chips follow each other without a space between their texts
        'Main hallgordon',
        'anna',
      ],
      [
        'dateDayTime 2019-11-22T20:00:00.000Z',
        'Finale gleich',
        'pages.announcementsAdmin.everyone',
        'pages.announcementsAdmin.deletedAuthor',
      ],
      [
        'dateDayTime 2019-11-22T21:00:00.000Z',
        'Turnier vorbei',
        // targeted, but every target was deleted meanwhile, so it reaches nobody
        'pages.announcementsAdmin.noRecipientsLeft',
        'anna',
      ],
    ])
  })

  it('should say that nothing is pending', () => {
    mockAnnouncements(false)

    renderComponent(ScheduledAnnouncements, { props: { items: [] } })

    expect(
      screen.getByText('pages.announcementsAdmin.noPending'),
    ).toBeInTheDocument()
  })

  it('should show no delete button without the permission', () => {
    mockAnnouncements(false)

    renderComponent(ScheduledAnnouncements, { props: { items: entries } })

    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-edit')).not.toBeInTheDocument()
    expect(screen.queryByTestId('scheduled-send-now')).not.toBeInTheDocument()
  })

  it('should hand the entry to edit to the page', async () => {
    mockAnnouncements(false, true)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('button-edit')[1])

    expect(view.emitted('edit')).toEqual([[entries[1]]])
  })

  it('should send an entry now after the confirmation and tell the page', async () => {
    const $announcements = mockAnnouncements(false, true)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('scheduled-send-now')[0])
    expect(
      await screen.findByText('pages.announcementsAdmin.sendNowText'),
    ).toBeInTheDocument()
    // the buttons of the rows carry the same name, so the one of the dialog is looked up in it
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'pages.announcementsAdmin.sendNow',
      }),
    )

    expect($announcements.apiScheduledSend).toHaveBeenCalledExactlyOnceWith(
      4,
      '2019-11-22T18:00:00.000Z',
    )
    expect(view.emitted('sent')).toHaveLength(1)
  })

  it('should disable the send button of an entry while its send runs', async () => {
    const $announcements = mockAnnouncements(false, true)
    const answer = Promise.withResolvers<{ id: number }>()
    $announcements.apiScheduledSend.mockReturnValue(answer.promise)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('scheduled-send-now')[0])
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'pages.announcementsAdmin.sendNow',
      }),
    )

    await waitFor(() => {
      expect(table().getAllByTestId('scheduled-send-now')[0]).toBeDisabled()
    })
    expect(table().getAllByTestId('scheduled-send-now')[1]).toBeEnabled()

    answer.resolve({ id: 9 })
    await waitFor(() => {
      expect(table().getAllByTestId('scheduled-send-now')[0]).toBeEnabled()
    })
    expect($announcements.apiScheduledSend).toHaveBeenCalledOnce()
    expect(view.emitted('sent')).toHaveLength(1)
  })

  it('should ask the page to reload when sending now failed', async () => {
    const $announcements = mockAnnouncements(false, true)
    $announcements.apiScheduledSend.mockResolvedValue(null)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('scheduled-send-now')[0])
    // the buttons of the rows carry the same name, so the one of the dialog is looked up in it
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'pages.announcementsAdmin.sendNow',
      }),
    )

    expect(view.emitted('sent')).toBeUndefined()
    // a 409 of an entry that moved on shows its next time at once, not only after the live update
    expect(view.emitted('refused')).toHaveLength(1)
  })

  it('should delete after the confirmation and tell the page', async () => {
    const $announcements = mockAnnouncements(true)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('button-delete')[1])
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($announcements.apiScheduledDelete).toHaveBeenCalledExactlyOnceWith(5)
    expect(view.emitted('deleted')).toHaveLength(1)
  })

  it('should ask the page to reload when the delete failed', async () => {
    const $announcements = mockAnnouncements(true)
    $announcements.apiScheduledDelete.mockResolvedValue(null)
    const view = renderComponent(ScheduledAnnouncements, {
      props: { items: entries },
    })

    await userEvent.click(table().getAllByTestId('button-delete')[0])
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect(view.emitted('deleted')).toBeUndefined()
    expect(view.emitted('refused')).toHaveLength(1)
  })
})
