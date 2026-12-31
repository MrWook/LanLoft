// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import { UserStatus } from '@repo/shared/src/api/userTypes'
import type { ScheduledAnnouncementEntry } from '@repo/shared/src/api/admin/announcements/scheduledAnnouncements.schema'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { tz } from '@date-fns/tz'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import DialogAnnouncement from './DialogAnnouncement.vue'

const {
  apiCreate,
  apiScheduledEdit,
  apiTargets,
  apiListUsers,
  isAllowedToListUsers,
} = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiScheduledEdit: vi.fn(),
  apiTargets: vi.fn(),
  apiListUsers: vi.fn(),
  isAllowedToListUsers: { value: false },
}))
vi.mock('~/composables/pages/general/useAnnouncements', () => ({
  default: () => ({ apiCreate, apiScheduledEdit, apiTargets }),
}))
// the party sits in Berlin, whatever zone the machine of the test runs in
vi.mock('~/composables/useTimeZone', () => ({
  default: () => ({
    timeZone: { value: 'Europe/Berlin' },
    inTimeZone: { value: tz('Europe/Berlin') },
  }),
}))
vi.mock('~/composables/pages/admin/useUsers', () => ({
  default: () => ({
    apiList: apiListUsers,
    isAllowedToList: isAllowedToListUsers,
  }),
}))

const userOf = (id: number, username: string, status: UserStatus) => ({
  id,
  username,
  status,
  isSuper: false,
  permissionGroupId: 2,
})

// Holds the open state like a page does, so the dialog really closes
const Host = defineComponent({
  emits: ['save'],
  setup: (_, { emit }) => {
    const isOpen = ref(true)
    return () =>
      h(DialogAnnouncement, {
        'modelValue': isOpen.value,
        'onUpdate:modelValue': (value: boolean) => {
          isOpen.value = value
        },
        'onSave': () => {
          emit('save')
        },
      })
  },
})

const getMessageField = () => {
  return screen.getByLabelText('pages.announcements.dialog.message')
}

const getRecipientsField = () => {
  return screen.getByRole('combobox', {
    name: 'pages.announcements.dialog.recipients',
  })
}

const getTakeoverSwitch = () => {
  return screen.getByLabelText('pages.announcements.dialog.takeover')
}

const pickRecipient = async (username: string) => {
  await userEvent.click(getRecipientsField())
  await userEvent.click(await screen.findByRole('option', { name: username }))
}

describe('DialogAnnouncement', () => {
  beforeEach(() => {
    apiCreate.mockReset()
    apiScheduledEdit.mockReset()
    apiTargets.mockReset()
    apiTargets.mockResolvedValue({
      tournaments: [{ id: 2, name: 'Cup' }],
      permissionGroups: [{ id: 4, name: 'Orga' }],
      seatingPlans: [{ id: 8, name: 'Main hall' }],
      seatingTables: [{ id: 21, name: 'C1–C8' }],
      seatingAreas: [{ id: 31, name: 'Corner' }],
      games: [{ id: 41, name: 'Quake' }],
    })
    apiListUsers.mockReset()
    apiListUsers.mockResolvedValue([
      userOf(3, 'gordon', UserStatus.ACTIVE),
      userOf(4, 'alyx', UserStatus.ACTIVE),
      userOf(5, 'barney', UserStatus.BLOCKED),
      userOf(6, 'eli', UserStatus.REGISTERED),
      userOf(7, 'breen', UserStatus.DELETED),
    ])
    isAllowedToListUsers.value = false
  })

  it('should show an empty message field limited to the length the server accepts', async () => {
    renderComponent(DialogAnnouncement, { props: { modelValue: true } })

    expect(
      await screen.findByText('pages.announcements.dialog.header'),
    ).toBeInTheDocument()
    expect(getMessageField()).toHaveValue('')
    expect(getMessageField()).toHaveAttribute(
      'maxlength',
      String(ANNOUNCEMENT_MAX_LENGTH),
    )

    // the counter shows up once the field has the focus
    await userEvent.click(getMessageField())
    expect(screen.getByText(`0 / ${ANNOUNCEMENT_MAX_LENGTH}`)).toBeVisible()
  })

  it('should start from the message of the template', async () => {
    renderComponent(DialogAnnouncement, {
      props: { modelValue: true, template: 'Pizza ist da' },
    })

    await screen.findByText('pages.announcements.dialog.header')
    expect(getMessageField()).toHaveValue('Pizza ist da')
  })

  it('should send the message and close', async () => {
    apiCreate.mockResolvedValue({ id: 9 })
    const view = renderComponent(Host)
    await screen.findByText('pages.announcements.dialog.header')

    await userEvent.type(getMessageField(), 'Pizza ist da')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.announcements.dialog.sendToEveryoneNow',
      }),
    )

    expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
      message: 'Pizza ist da',
    })
    expect(view.emitted('save')).toHaveLength(1)
    await waitFor(() => {
      expect(getMessageField()).not.toBeVisible()
    })
    expect(getMessageField()).toHaveValue('')
  })

  describe('takeover', () => {
    it('sends the duration of a takeover', async () => {
      apiCreate.mockResolvedValue({ id: 9 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Pizza ist da')
      await userEvent.click(getTakeoverSwitch())
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendToEveryoneNow',
        }),
      )

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Pizza ist da',
        takeoverSeconds: 60,
      })
    })

    it('disables the takeover with targets', async () => {
      isAllowedToListUsers.value = true
      apiCreate.mockResolvedValue({ id: 9 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')
      const takeover = getTakeoverSwitch()
      await userEvent.click(takeover)
      expect(takeover).toBeChecked()

      await userEvent.type(getMessageField(), 'Deine Pizza ist fertig')
      await pickRecipient('gordon')

      expect(takeover).toBeDisabled()
      expect(takeover).not.toBeChecked()
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendNow',
        }),
      )
      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Deine Pizza ist fertig',
        userIds: [3],
      })
    })
  })

  it('should not send an empty message', async () => {
    const view = renderComponent(DialogAnnouncement, {
      props: { modelValue: true },
    })

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'pages.announcements.dialog.sendToEveryoneNow',
      }),
    )

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(apiCreate).not.toHaveBeenCalled()
    expect(view.emitted('save')).toBeUndefined()
  })

  it('should stay open when sending failed', async () => {
    apiCreate.mockResolvedValue(null)
    const view = renderComponent(DialogAnnouncement, {
      props: { modelValue: true },
    })
    await screen.findByText('pages.announcements.dialog.header')

    await userEvent.type(getMessageField(), 'Pizza ist da')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.announcements.dialog.sendToEveryoneNow',
      }),
    )

    expect(apiCreate).toHaveBeenCalledOnce()
    expect(view.emitted('save')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getMessageField()).toHaveValue('Pizza ist da')
  })

  describe('recipients', () => {
    it('should not offer recipients without the permission to list the users', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      expect(
        screen.queryByRole('combobox', {
          name: 'pages.announcements.dialog.recipients',
        }),
      ).not.toBeInTheDocument()
      expect(apiListUsers).not.toHaveBeenCalled()
    })

    it('should offer the active users sorted by name', async () => {
      isAllowedToListUsers.value = true
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.click(getRecipientsField())

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'alyx',
        'gordon',
      ])
    })

    it('should send the message to the picked users and start empty again', async () => {
      isAllowedToListUsers.value = true
      apiCreate.mockResolvedValue({ id: 9 })
      // the prop stays true, so the dialog stays open for the next one
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Deine Pizza ist fertig')
      await pickRecipient('gordon')
      await pickRecipient('alyx')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendNow',
        }),
      )
      await userEvent.type(getMessageField(), 'Pizza ist da')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendToEveryoneNow',
        }),
      )

      expect(apiCreate).toHaveBeenNthCalledWith(1, {
        message: 'Deine Pizza ist fertig',
        userIds: [3, 4],
      })
      expect(apiCreate).toHaveBeenNthCalledWith(2, {
        message: 'Pizza ist da',
      })
    })
  })

  describe('targets and send time', () => {
    // the send times of these tests lie ahead, whenever the test runs
    beforeEach(() => {
      vi.spyOn(Date, 'now').mockReturnValue(
        new Date('2026-06-01T10:00:00.000Z').getTime(),
      )
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    const pickTarget = async (field: string, name: string) => {
      await userEvent.click(
        screen.getByRole('combobox', {
          name: `pages.announcements.dialog.${field}`,
        }),
      )
      await userEvent.click(await screen.findByRole('option', { name }))
    }

    it('should send a plan and a user at the time of the party', async () => {
      isAllowedToListUsers.value = true
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Essen im Saal')
      await pickRecipient('gordon')
      await pickTarget('seatingPlans', 'Main hall')
      // 20:30 in Berlin in winter is 19:30 UTC
      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '2026-12-01T20:30',
      )
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.scheduleFor',
        }),
      )

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Essen im Saal',
        userIds: [3],
        targets: [{ kind: 'seatingPlan', id: 8 }],
        sendAt: '2026-12-01T19:30:00.000Z',
      })
    })

    it('sends the picked table, area and game as targets', async () => {
      apiCreate.mockResolvedValue({ id: 1, scheduledId: null })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Los geht es')
      await pickTarget('seatingTables', 'C1–C8')
      await pickTarget('seatingAreas', 'Corner')
      await pickTarget('games', 'Quake')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendNow',
        }),
      )

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Los geht es',
        targets: [
          { kind: 'seatingTable', id: 21 },
          { kind: 'seatingArea', id: 31 },
          { kind: 'game', id: 41 },
        ],
      })
    })

    it('should read the time in the summer time of the party', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Essen im Saal')
      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '2026-07-01T20:30',
      )
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.scheduleFor',
        }),
      )

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Essen im Saal',
        sendAt: '2026-07-01T18:30:00.000Z',
      })
    })

    it('should refuse a send time with only the date or the time filled', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Essen im Saal')
      // the browser reports a half-filled input with an empty value and this flag
      Object.defineProperty(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        'validity',
        { value: { badInput: true } },
      )
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendToEveryoneNow',
        }),
      )

      expect(
        await screen.findByText('pages.announcements.dialog.sendAtIncomplete'),
      ).toBeTruthy()
      expect(apiCreate).not.toHaveBeenCalled()
    })

    it('should send a tournament and a permission group without a time', async () => {
      apiCreate.mockResolvedValue({ id: 1, scheduledId: null })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Finale')
      await pickTarget('permissionGroups', 'Orga')
      await pickTarget('tournaments', 'Cup')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendNow',
        }),
      )

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Finale',
        targets: [
          { kind: 'tournament', id: 2 },
          { kind: 'permissionGroup', id: 4 },
        ],
      })
    })

    it('should close as after any send when nobody was left to receive it', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: null })
      const view = renderComponent(Host)
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.type(getMessageField(), 'Finale')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendToEveryoneNow',
        }),
      )

      expect(view.emitted('save')).toHaveLength(1)
    })

    it('should name the time on the button of a scheduled one', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '2026-12-01T20:30',
      )

      expect(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.scheduleFor',
        }),
      ).toBeInTheDocument()
      expect(useI18n().t).toHaveBeenCalledWith(
        'pages.announcements.dialog.scheduleFor',
        { time: 'dateDayTime 2026-12-01T19:30:00.000Z' },
      )
    })

    it('should say "send now" for a time that has passed, which the server sends at once', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '2026-05-01T20:30',
      )

      expect(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.sendToEveryoneNow',
        }),
      ).toBeInTheDocument()
    })

    it('should say that empty pickers mean everyone, without the users picker too', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      expect(
        screen.getByTestId('announcement-recipients-hint'),
      ).toHaveTextContent('pages.announcements.dialog.recipientsHint')
    })

    it('should offer no targets when they could not be loaded', async () => {
      apiTargets.mockResolvedValue(null)
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      await userEvent.click(
        screen.getByRole('combobox', {
          name: 'pages.announcements.dialog.tournaments',
        }),
      )

      expect(screen.queryByRole('option')).not.toBeInTheDocument()
    })
  })

  describe('repeat', () => {
    beforeEach(() => {
      vi.spyOn(Date, 'now').mockReturnValue(
        new Date('2026-06-01T10:00:00.000Z').getTime(),
      )
      // a date, which the settings read as its UTC midnight
      useSettings().settings.value.config.lanPartyEnd = new Date('2026-12-03')
    })
    afterEach(() => {
      vi.restoreAllMocks()
    })

    const fillSchedule = async () => {
      await screen.findByText('pages.announcements.dialog.header')
      await userEvent.type(getMessageField(), 'Pizza ist da')
      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '2026-12-01T20:30',
      )
    }
    const pickRepeat = async (name: string) => {
      await userEvent.click(
        screen.getByRole('combobox', {
          name: 'pages.announcements.dialog.repeat',
        }),
      )
      await userEvent.click(await screen.findByRole('option', { name }))
    }
    const schedule = () =>
      userEvent.click(
        screen.getByRole('button', {
          name: 'pages.announcements.dialog.scheduleFor',
        }),
      )

    it('sends a daily repeat', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()

      await pickRepeat('pages.announcements.dialog.repeatDaily')
      await schedule()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Pizza ist da',
        sendAt: '2026-12-01T19:30:00.000Z',
        repeatEveryHours: 24,
      })
    })

    it('sends every 3 hours', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()

      await pickRepeat('pages.announcements.dialog.repeatHoursOption')
      expect(
        screen.getByLabelText('pages.announcements.dialog.repeatHours'),
      ).toHaveValue(3)
      await schedule()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Pizza ist da',
        sendAt: '2026-12-01T19:30:00.000Z',
        repeatEveryHours: 3,
      })
    })

    it("leaves the end empty and names the party's end", async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()

      await pickRepeat('pages.announcements.dialog.repeatDaily')

      expect(
        screen.getByLabelText('pages.announcements.dialog.repeatUntil'),
      ).toHaveValue('')
      // 00:00 of the day after the last day, in Berlin
      expect(useNuxtApp().$i18n.t).toHaveBeenCalledWith(
        'pages.announcements.dialog.repeatUntilHint',
        { end: '2026-12-04 00:00' },
      )
    })

    it('sends an end that was typed', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()
      await pickRepeat('pages.announcements.dialog.repeatDaily')
      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.repeatUntil'),
        '2026-12-02T18:00',
      )

      await schedule()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Pizza ist da',
        sendAt: '2026-12-01T19:30:00.000Z',
        repeatEveryHours: 24,
        repeatUntil: '2026-12-02T17:00:00.000Z',
      })
    })

    it('sends no repeat by default', async () => {
      apiCreate.mockResolvedValue({ id: null, scheduledId: 5 })
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()

      await schedule()

      expect(apiCreate).toHaveBeenCalledExactlyOnceWith({
        message: 'Pizza ist da',
        sendAt: '2026-12-01T19:30:00.000Z',
      })
    })

    it('hides the repeat for a send at once', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await screen.findByText('pages.announcements.dialog.header')

      expect(
        screen.queryByTestId('announcement-repeat'),
      ).not.toBeInTheDocument()
    })

    it('refuses hours outside of 1 to 23', async () => {
      renderComponent(DialogAnnouncement, { props: { modelValue: true } })
      await fillSchedule()
      await pickRepeat('pages.announcements.dialog.repeatHoursOption')

      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.repeatHours'),
        '24',
      )
      await schedule()

      expect(
        await screen.findByText(
          'pages.announcements.dialog.repeatHoursInvalid',
        ),
      ).toBeTruthy()
      expect(apiCreate).not.toHaveBeenCalled()
    })

    it('prefills the repeat of an entry and sends it again on an edit', async () => {
      apiScheduledEdit.mockResolvedValue({})
      renderComponent(DialogAnnouncement, {
        props: {
          modelValue: true,
          data: {
            id: 4,
            message: 'Essen im Saal',
            sendAt: '2026-12-01T19:30:00.000Z',
            createdBy: 'anna',
            takeoverSeconds: null,
            repeatEveryHours: 6,
            repeatUntil: '2026-12-02T17:00:00.000Z',
            missedAt: null,
            isTargeted: false,
            targets: [],
          },
        },
      })
      await screen.findByText('pages.announcements.dialog.editHeader')

      expect(
        screen.getByLabelText('pages.announcements.dialog.repeatHours'),
      ).toHaveValue(6)
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiScheduledEdit).toHaveBeenCalledExactlyOnceWith(
        4,
        {
          message: 'Essen im Saal',
          sendAt: '2026-12-01T19:30:00.000Z',
          expectedSendAt: '2026-12-01T19:30:00.000Z',
          repeatEveryHours: 6,
          repeatUntil: '2026-12-02T17:00:00.000Z',
        },
        expect.any(Function) as unknown,
      )
    })

    it('keeps the end of a series without one empty on an edit', async () => {
      apiScheduledEdit.mockResolvedValue({})
      renderComponent(DialogAnnouncement, {
        props: {
          modelValue: true,
          data: {
            id: 4,
            message: 'Essen im Saal',
            sendAt: '2026-12-01T19:30:00.000Z',
            createdBy: 'anna',
            takeoverSeconds: null,
            repeatEveryHours: 24,
            repeatUntil: null,
            missedAt: null,
            isTargeted: false,
            targets: [],
          },
        },
      })
      await screen.findByText('pages.announcements.dialog.editHeader')

      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiScheduledEdit).toHaveBeenCalledExactlyOnceWith(
        4,
        {
          message: 'Essen im Saal',
          sendAt: '2026-12-01T19:30:00.000Z',
          expectedSendAt: '2026-12-01T19:30:00.000Z',
          repeatEveryHours: 24,
        },
        expect.any(Function) as unknown,
      )
    })
  })

  describe('editing a pending one', () => {
    const entry: ScheduledAnnouncementEntry = {
      id: 4,
      message: 'Essen im Saal',
      // 20:30 in Berlin
      sendAt: '2026-12-01T19:30:00.000Z',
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
    }

    // Holds the open state and the entry like the page does
    const EditHost = defineComponent({
      props: { entry: { type: Object, default: null } },
      emits: ['edit', 'save'],
      setup: (props, { emit }) => {
        const isOpen = ref(true)
        return () =>
          h(DialogAnnouncement, {
            'modelValue': isOpen.value,
            'data': props.entry as ScheduledAnnouncementEntry | null,
            'onUpdate:modelValue': (value: boolean) => {
              isOpen.value = value
            },
            'onEdit': () => {
              emit('edit')
            },
          })
      },
    })

    it('should start from the entry and save it with its targets kept', async () => {
      apiScheduledEdit.mockResolvedValue({})
      const view = renderComponent(EditHost, { props: { entry } })
      await screen.findByText('pages.announcements.dialog.editHeader')

      expect(getMessageField()).toHaveValue('Essen im Saal')
      expect(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
      ).toHaveValue('2026-12-01T20:30')
      await userEvent.type(getMessageField(), '!')
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      // the user stays a recipient even without the permission to list the users
      expect(apiScheduledEdit).toHaveBeenCalledExactlyOnceWith(
        4,
        {
          message: 'Essen im Saal!',
          userIds: [3],
          targets: [{ kind: 'seatingPlan', id: 8 }],
          sendAt: '2026-12-01T19:30:00.000Z',
          expectedSendAt: '2026-12-01T19:30:00.000Z',
        },
        expect.any(Function) as unknown,
      )
      expect(view.emitted('edit')).toHaveLength(1)
      await waitFor(() => {
        expect(getMessageField()).not.toBeVisible()
      })
    })

    it('fills the three pickers when editing a pending entry', async () => {
      apiScheduledEdit.mockResolvedValue({})
      renderComponent(EditHost, {
        props: {
          entry: {
            ...entry,
            targets: [
              {
                kind: AnnouncementTargetKind.SEATING_TABLE,
                id: 21,
                name: 'C1–C8',
              },
              {
                kind: AnnouncementTargetKind.SEATING_AREA,
                id: 31,
                name: 'Corner',
              },
              { kind: AnnouncementTargetKind.GAME, id: 41, name: 'Quake' },
            ],
          },
        },
      })
      await screen.findByText('pages.announcements.dialog.editHeader')

      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(apiScheduledEdit).toHaveBeenCalledExactlyOnceWith(
        4,
        {
          message: 'Essen im Saal',
          targets: [
            { kind: 'seatingTable', id: 21 },
            { kind: 'seatingArea', id: 31 },
            { kind: 'game', id: 41 },
          ],
          sendAt: '2026-12-01T19:30:00.000Z',
          expectedSendAt: '2026-12-01T19:30:00.000Z',
        },
        expect.any(Function) as unknown,
      )
    })

    it('should not save without a send time', async () => {
      renderComponent(EditHost, { props: { entry } })
      await screen.findByText('pages.announcements.dialog.editHeader')

      await fireEvent.update(
        screen.getByLabelText('pages.announcements.dialog.sendAt'),
        '',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(
        await screen.findByText(
          'pages.announcements.dialog.sendAtEditIncomplete',
        ),
      ).toBeTruthy()
      expect(apiScheduledEdit).not.toHaveBeenCalled()
    })

    it('should stay open when the edit failed', async () => {
      apiScheduledEdit.mockResolvedValue(null)
      const view = renderComponent(EditHost, { props: { entry } })
      await screen.findByText('pages.announcements.dialog.editHeader')

      await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

      expect(view.emitted('edit')).toBeUndefined()
      expect(getMessageField()).toBeVisible()
    })

    it.each(['scheduledAnnouncementMoved', 'notFound'])(
      'should close and reload when the server refuses the edit with %s',
      async (code) => {
        apiScheduledEdit.mockImplementation(
          (
            _id: number,
            _body: unknown,
            onError: (code: unknown) => boolean,
          ) => {
            onError(code)
            return Promise.resolve(null)
          },
        )
        const view = renderComponent(EditHost, { props: { entry } })
        await screen.findByText('pages.announcements.dialog.editHeader')

        await userEvent.click(screen.getByRole('button', { name: 'form.edit' }))

        expect(view.emitted('edit')).toHaveLength(1)
        await waitFor(() => {
          expect(getMessageField()).not.toBeVisible()
        })
      },
    )

    it('should warn that an entry whose targets were all deleted goes to everyone', async () => {
      renderComponent(EditHost, {
        props: { entry: { ...entry, targets: [] } },
      })
      await screen.findByText('pages.announcements.dialog.editHeader')

      expect(
        screen.getByTestId('announcement-targets-gone'),
      ).toBeInTheDocument()
    })

    it('should not warn for an entry for everyone', async () => {
      renderComponent(EditHost, {
        props: { entry: { ...entry, isTargeted: false, targets: [] } },
      })
      await screen.findByText('pages.announcements.dialog.editHeader')

      expect(
        screen.queryByTestId('announcement-targets-gone'),
      ).not.toBeInTheDocument()
    })
  })
})
