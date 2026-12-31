// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  ADMIN_ANNOUNCEMENTS_LIMIT,
  type ListAdminAnnouncementsPayloadSchema,
} from '@repo/shared/src/api/admin/announcements/listAdminAnnouncements.schema'
import type { ListScheduledAnnouncementsPayloadSchema } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useAnnouncements from '~/composables/pages/general/useAnnouncements'
import Announcements from './announcements.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/pages/general/useAnnouncements', () => ({
  default: vi.fn(),
}))

// Shows whether it is mounted and open, the template it got, and lets a test emit its save
const DialogAnnouncement = defineComponent({
  props: {
    modelValue: { type: Boolean, default: false },
    template: { type: String as () => string | null, default: null },
    data: { type: Object as () => { id: number } | null, default: null },
  },
  emits: ['save', 'edit'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    const saveEdit = () => {
      emit('edit')
    }
    return () =>
      h('div', [
        'announcement dialog mounted',
        props.modelValue
          ? h('div', { 'data-testid': 'dialog-announcement' }, [
              h(
                'span',
                { 'data-testid': 'dialog-template' },
                props.template ?? 'no template',
              ),
              h(
                'span',
                { 'data-testid': 'dialog-edit-id' },
                props.data ? String(props.data.id) : 'no entry',
              ),
              h('button', { onClick: save }, 'dialog save'),
              h('button', { onClick: saveEdit }, 'dialog edit'),
            ])
          : null,
      ])
  },
})

// Shows the pending ones it got and lets a test emit that one was deleted, sent, refused or is to be edited
const ScheduledAnnouncements = defineComponent({
  props: { items: { type: Array, default: () => [] } },
  emits: ['deleted', 'sent', 'refused', 'edit'],
  setup: (props, { emit }) => {
    const deleted = () => {
      emit('deleted')
    }
    const sent = () => {
      emit('sent')
    }
    const refused = () => {
      emit('refused')
    }
    const editFirst = () => {
      emit('edit', props.items[0])
    }
    return () =>
      h('div', { 'data-testid': 'scheduled' }, [
        h(
          'span',
          { 'data-testid': 'scheduled-count' },
          String(props.items.length),
        ),
        h('button', { onClick: deleted }, 'scheduled deleted'),
        h('button', { onClick: sent }, 'scheduled sent'),
        h('button', { onClick: refused }, 'scheduled refused'),
        h('button', { onClick: editFirst }, 'scheduled edit'),
      ])
  },
})

const scheduled: ListScheduledAnnouncementsPayloadSchema = [
  {
    id: 4,
    message: 'Essen im Saal',
    sendAt: '2019-11-22T18:00:00.000Z',
    takeoverSeconds: null,
    repeatEveryHours: null,
    repeatUntil: null,
    missedAt: null,
    createdBy: 'anna',
    isTargeted: false,
    targets: [],
  },
]

const announcements: ListAdminAnnouncementsPayloadSchema = [
  {
    id: 3,
    message: 'Deine Pizza ist fertig',
    createdAt: '2019-11-22T13:00:00.000Z',
    isTargeted: true,
    takeoverUntil: null,
    recipients: [
      { id: 5, username: 'anna' },
      { id: 6, username: 'bert' },
    ],
  },
  {
    id: 2,
    message: 'Für niemanden mehr',
    createdAt: '2019-11-22T12:00:00.000Z',
    isTargeted: true,
    takeoverUntil: null,
    recipients: [],
  },
  {
    id: 1,
    message: 'Pizza ist da',
    createdAt: '2019-11-21T12:00:00.000Z',
    isTargeted: false,
    takeoverUntil: null,
    recipients: [],
  },
]

interface Permissions {
  isAllowedToAdd?: boolean
  isAllowedToDelete?: boolean
}

const mockAnnouncements = (permissions: Permissions = {}) => {
  const $announcements = {
    apiList: vi.fn(),
    apiAdminList: vi.fn().mockResolvedValue(announcements),
    apiScheduledList: vi.fn().mockResolvedValue(scheduled),
    apiScheduledDelete: vi.fn(),
    apiScheduledEdit: vi.fn(),
    apiScheduledSend: vi.fn(),
    apiTargets: vi.fn(),
    apiCreate: vi.fn(),
    apiEndTakeover: vi.fn().mockResolvedValue({}),
    apiDelete: vi.fn().mockResolvedValue({}),
    isAllowedToList: computed(() => true),
    isAllowedToAdd: computed(() => permissions.isAllowedToAdd ?? false),
    isAllowedToDelete: computed(() => permissions.isAllowedToDelete ?? false),
    isAllowedToDeleteScheduled: computed(() => false),
    isAllowedToEditScheduled: computed(() => false),
  }
  vi.mocked(useAnnouncements).mockReturnValue($announcements)
  return $announcements
}

const renderPage = () =>
  renderAsyncComponent(Announcements, {
    global: { stubs: { DialogAnnouncement, ScheduledAnnouncements } },
  })

const getRow = (message: string) => {
  return screen.getByRole('cell', { name: message }).closest('tr')!
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

describe('announcements admin page', () => {
  it('should set the page title', async () => {
    mockAnnouncements()

    await renderPage()

    expect(pageTitle()).toBe('menu.admin.announcementsAdmin')
  })

  it('should show every announcement newest first with its recipients', async () => {
    mockAnnouncements()

    await renderPage()

    expect(
      screen
        .getAllByRole('columnheader')
        .map((header) => header.textContent.trim()),
    ).toEqual([
      'pages.announcementsAdmin.table.createdAt',
      'pages.announcementsAdmin.table.message',
      'pages.announcementsAdmin.table.recipients',
      'pages.announcementsAdmin.table.actions',
    ])
    const rows = screen.getAllByRole<HTMLTableRowElement>('row').slice(1)
    expect(
      rows.map((row) =>
        Array.from(row.cells)
          .slice(0, 3)
          .map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      [
        'dateDayTime 2019-11-22T13:00:00.000Z',
        'Deine Pizza ist fertig',
        'anna, bert',
      ],
      [
        'dateDayTime 2019-11-22T12:00:00.000Z',
        'Für niemanden mehr',
        'pages.announcementsAdmin.noRecipientsLeft',
      ],
      [
        'dateDayTime 2019-11-21T12:00:00.000Z',
        'Pizza ist da',
        'pages.announcementsAdmin.everyone',
      ],
    ])
  })

  it('should show the pending announcements above the sent ones', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })

    await renderPage()

    expect(screen.getByTestId('scheduled-count')).toHaveTextContent('1')
    expect($announcements.apiScheduledList).toHaveBeenCalledOnce()
    expect(
      screen
        .getByText('pages.announcementsAdmin.pending')
        .compareDocumentPosition(
          screen.getByText('pages.announcementsAdmin.sent'),
        ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('should not ask for the pending ones without the permission to send', async () => {
    const $announcements = mockAnnouncements()

    await renderPage()

    expect($announcements.apiScheduledList).not.toHaveBeenCalled()
    expect(screen.queryByTestId('scheduled')).not.toBeInTheDocument()
  })

  it('should reload the pending ones after one was deleted', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'scheduled deleted' }),
    )

    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(2)
  })

  it('should reload the pending ones after one was sent early', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'scheduled sent' }),
    )

    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(2)
    expect($announcements.apiAdminList).toHaveBeenCalledTimes(2)
  })

  it('should reload both lists at once when a send or delete was refused', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'scheduled refused' }),
    )

    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(2)
    expect($announcements.apiAdminList).toHaveBeenCalledTimes(2)
  })

  it('should open the dialog with a pending one to edit and reload after the edit', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', { name: 'scheduled edit' }),
    )
    expect(screen.getByTestId('dialog-edit-id')).toHaveTextContent('4')
    expect(screen.getByTestId('dialog-template')).toHaveTextContent(
      'no template',
    )
    await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(2)
  })

  it('should open the dialog to add without the entry edited before', async () => {
    mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()
    await userEvent.click(
      screen.getByRole('button', { name: 'scheduled edit' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'dialog edit' }))

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-edit-id')).toHaveTextContent('no entry')
  })

  it('should reload the pending ones after saving and on a live update', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))
    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(2)

    $announcements.apiScheduledList.mockResolvedValue([])
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect($announcements.apiScheduledList).toHaveBeenCalledTimes(3)
    expect(screen.getByTestId('scheduled-count')).toHaveTextContent('0')
  })

  it('should not show any actions without permissions', async () => {
    mockAnnouncements()

    await renderPage()

    expect(getRow('Pizza ist da')).toBeInTheDocument()
    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('announcement-use-template'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('announcement dialog mounted'),
    ).not.toBeInTheDocument()
  })

  it('should open the dialog to add an announcement and reload after saving', async () => {
    const $announcements = mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

    expect($announcements.apiAdminList).toHaveBeenCalledTimes(2)
  })

  it('should open the dialog with the message of a sent announcement as the template', async () => {
    mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()

    await userEvent.click(
      within(getRow('Pizza ist da')).getByRole('button', {
        name: 'pages.announcementsAdmin.useAsTemplate',
      }),
    )
    expect(screen.getByTestId('dialog-template')).toHaveTextContent(
      'Pizza ist da',
    )
  })

  it('should open the dialog without a template from the add button', async () => {
    mockAnnouncements({ isAllowedToAdd: true })
    await renderPage()
    await userEvent.click(
      within(getRow('Pizza ist da')).getByTestId('announcement-use-template'),
    )
    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

    await userEvent.click(screen.getByTestId('dialog-open-add'))

    expect(screen.getByTestId('dialog-template')).toHaveTextContent(
      'no template',
    )
  })

  it('should delete an announcement after the confirmation and reload', async () => {
    const $announcements = mockAnnouncements({ isAllowedToDelete: true })
    await renderPage()
    expect(table().getAllByTestId('button-delete')).toHaveLength(3)

    await userEvent.click(
      within(getRow('Pizza ist da')).getByTestId('button-delete'),
    )
    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect($announcements.apiDelete).toHaveBeenCalledExactlyOnceWith(1)
    expect($announcements.apiAdminList).toHaveBeenCalledTimes(2)
  })

  it('should reload the announcements on a live update', async () => {
    const $announcements = mockAnnouncements()
    await renderPage()
    $announcements.apiAdminList.mockResolvedValue([announcements[0]])

    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(screen.queryByText('Pizza ist da')).not.toBeInTheDocument()
    expect(table().getByText('Deine Pizza ist fertig')).toBeInTheDocument()
  })

  it('should not say the list is cut while it is shorter than the limit', async () => {
    mockAnnouncements()

    await renderPage()

    expect(screen.queryByTestId('announcements-limited')).toBeNull()
  })

  it('should say that only the newest are shown once the server sent as many as the limit', async () => {
    const $announcements = mockAnnouncements()
    $announcements.apiAdminList.mockResolvedValue(
      Array.from({ length: ADMIN_ANNOUNCEMENTS_LIMIT }, (_, index) => ({
        ...announcements[2],
        id: index + 1,
      })),
    )

    await renderPage()

    expect(screen.getByTestId('announcements-limited')).toHaveTextContent(
      'pages.announcementsAdmin.limited',
    )
  })
  it('should name the first five recipients and count the rest, with the whole list as the tooltip', async () => {
    const $announcements = mockAnnouncements()
    const usernames = Array.from({ length: 8 }, (_, index) => `user${index}`)
    $announcements.apiAdminList.mockResolvedValue([
      {
        ...announcements[0],
        recipients: usernames.map((username, index) => ({
          id: index + 10,
          username,
        })),
      },
    ])

    await renderPage()

    const cell = table().getByTestId('announcement-recipients')
    expect(cell).toHaveTextContent(
      'user0, user1, user2, user3, user4 pages.announcementsAdmin.moreRecipients',
    )
    expect(useI18n().t).toHaveBeenCalledWith(
      'pages.announcementsAdmin.moreRecipients',
      { count: 3 },
    )
    expect(cell).toHaveAttribute('title', usernames.join(', '))
  })

  it('should show no tooltip while every recipient is named', async () => {
    mockAnnouncements()

    await renderPage()

    expect(
      within(getRow('Deine Pizza ist fertig')).getByTestId(
        'announcement-recipients',
      ),
    ).not.toHaveAttribute('title')
  })

  it('should say the list failed to load instead of showing it empty and retry', async () => {
    const $announcements = mockAnnouncements()
    $announcements.apiAdminList.mockResolvedValueOnce(null)

    await renderPage()

    expect(screen.queryByTestId('data-table')).toBeNull()
    await userEvent.click(screen.getByTestId('load-failed-retry'))

    expect(await screen.findByTestId('data-table')).toHaveTextContent(
      'Pizza ist da',
    )
    expect(screen.queryByTestId('load-failed')).toBeNull()
  })
  describe('with a takeover', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
      vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    const withTakeover = (takeoverUntil: string) => {
      const $announcements = mockAnnouncements({ isAllowedToAdd: true })
      $announcements.apiAdminList.mockResolvedValue(
        announcements.map((entry) =>
          entry.id === 1 ? { ...entry, takeoverUntil } : entry,
        ),
      )
      return $announcements
    }

    it('ends a running takeover', async () => {
      const $announcements = withTakeover('2019-11-22T13:05:00.000Z')
      await renderPage()

      const row = screen
        .getByRole('cell', { name: /Pizza ist da/ })
        .closest('tr')
      await userEvent.click(
        within(row ?? document.body).getByTestId('announcement-end-takeover'),
      )

      expect($announcements.apiEndTakeover).toHaveBeenCalledExactlyOnceWith(1)
      expect($announcements.apiAdminList).toHaveBeenCalledTimes(2)
    })

    it('should offer no end for a takeover that is over or for a plain announcement', async () => {
      withTakeover('2019-11-22T12:59:00.000Z')

      await renderPage()

      expect(
        screen.queryByTestId('announcement-end-takeover'),
      ).not.toBeInTheDocument()
    })

    it('should offer no end without the permission to create', async () => {
      const $announcements = withTakeover('2019-11-22T13:05:00.000Z')
      $announcements.isAllowedToAdd = computed(() => false)

      await renderPage()

      expect(
        screen.queryByTestId('announcement-end-takeover'),
      ).not.toBeInTheDocument()
    })
  })
})
