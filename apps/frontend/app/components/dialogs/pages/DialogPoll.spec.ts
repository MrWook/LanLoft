// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { PollEntry } from '@repo/shared/src/api/general/poll/listPolls.schema'
import { POLL_MAX_ITEMS } from '@repo/shared/src/api/general/poll/pollFields.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogPoll from './DialogPoll.vue'

const { apiCreate, apiUpdate } = vi.hoisted(() => ({
  apiCreate: vi.fn(),
  apiUpdate: vi.fn(),
}))
vi.mock('~/composables/pages/general/usePolls', () => ({
  default: () => ({ apiCreate, apiUpdate }),
}))

// Wall clocks of the party's zone, Europe/Berlin (UTC+1 in November), which the expiry field shows and reads whatever
// zone the machine running the spec is set to (try `TZ=America/New_York`)
const berlin = (wallClock: string) => new Date(`${wallClock}+01:00`)
const now = berlin('2019-11-22T14:00:00')
const isoDate = (wallClock: string) => berlin(wallClock).toISOString()

const poll: PollEntry = {
  id: 4,
  title: 'Next game?',
  description: 'After the break',
  expires: isoDate('2019-11-22T16:30:00'),
  createdAt: isoDate('2019-11-22T13:00:00'),
  multiSelect: false,
  items: [
    { id: 1, name: 'CS2', votes: null },
    { id: 2, name: 'Quake', votes: null },
    { id: 3, name: 'Worms', votes: null },
  ],
  voters: 0,
  ownVotes: [],
}

const renderDialog = (data?: PollEntry) => {
  return renderComponent(DialogPoll, { props: { modelValue: true, data } })
}

const getTitle = () => screen.getByLabelText('pages.poll.dialog.title')
const getDescription = () =>
  screen.getByLabelText('pages.poll.dialog.description')
const getExpires = () => screen.getByLabelText('pages.poll.dialog.expires')
const getMultiSelect = () =>
  screen.getByLabelText('pages.poll.dialog.multiSelect')
const getItems = () => screen.getAllByLabelText('pages.poll.dialog.item')
const getRemoveButtons = () =>
  screen.getAllByRole('button', { name: 'pages.poll.dialog.removeItem' })
const getAddButton = () =>
  screen.getByRole('button', { name: 'pages.poll.dialog.addItem' })
const submit = async (name = 'form.submit') => {
  await userEvent.click(screen.getByRole('button', { name }))
}

describe('DialogPoll', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    apiCreate.mockReset()
    apiUpdate.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('adding', () => {
    it('should open an empty form with two items, ending in an hour', async () => {
      renderDialog()

      expect(
        await screen.findByText('pages.poll.dialog.header'),
      ).toBeInTheDocument()
      expect(getTitle()).toHaveValue('')
      expect(getDescription()).toHaveValue('')
      expect(getExpires()).toHaveValue('2019-11-22T15:00')
      expect(getExpires()).toHaveAttribute('type', 'datetime-local')
      expect(getMultiSelect()).not.toBeChecked()
      expect(getMultiSelect()).toBeEnabled()
      expect(
        getItems().map((item) => (item as HTMLInputElement).value),
      ).toEqual(['', ''])
      expect(screen.getByRole('button', { name: 'form.submit' })).toBeVisible()
    })

    it('should move a default end that passed while the page stayed open', async () => {
      const view = renderComponent(DialogPoll, {
        props: { modelValue: false },
      })
      vi.setSystemTime(berlin('2019-11-22T17:30:00'))

      await view.rerender({ modelValue: true })

      expect(getExpires()).toHaveValue('2019-11-22T18:30')
    })

    it('should name the limits of the items', () => {
      renderDialog()

      expect(screen.getByTestId('poll-dialog-item-limits')).toHaveTextContent(
        'pages.poll.dialog.itemLimits',
      )
    })

    it('should keep at least two items', async () => {
      renderDialog()
      await screen.findByText('pages.poll.dialog.header')

      expect(getRemoveButtons()).toHaveLength(2)
      getRemoveButtons().forEach((button) => {
        expect(button).toBeDisabled()
      })

      await userEvent.click(getAddButton())

      expect(getItems()).toHaveLength(3)
      getRemoveButtons().forEach((button) => {
        expect(button).toBeEnabled()
      })
    })

    it('should remove the item of the button', async () => {
      renderDialog()
      await screen.findByText('pages.poll.dialog.header')
      await userEvent.click(getAddButton())
      await userEvent.type(getItems()[0], 'CS2')
      await userEvent.type(getItems()[1], 'Quake')
      await userEvent.type(getItems()[2], 'Worms')

      await userEvent.click(getRemoveButtons()[1])

      expect(
        getItems().map((item) => (item as HTMLInputElement).value),
      ).toEqual(['CS2', 'Worms'])
    })

    it(`should offer at most ${POLL_MAX_ITEMS} items`, async () => {
      renderDialog()
      await screen.findByText('pages.poll.dialog.header')

      for (let count = 2; count < POLL_MAX_ITEMS; count += 1) {
        await userEvent.click(getAddButton())
      }

      expect(getItems()).toHaveLength(POLL_MAX_ITEMS)
      expect(getAddButton()).toBeDisabled()
    })

    it('should require a title and every item, spaces alone do not count', async () => {
      renderDialog()
      await screen.findByText('pages.poll.dialog.header')
      await userEvent.type(getTitle(), '   ')
      await userEvent.type(getItems()[0], 'CS2')

      await submit()

      expect(
        await screen.findAllByText('form.validation.required'),
      ).toHaveLength(2)
      expect(apiCreate).not.toHaveBeenCalled()
    })

    it('should refuse an end in the past', async () => {
      renderDialog()
      await screen.findByText('pages.poll.dialog.header')
      await userEvent.type(getTitle(), 'Next game?')
      await userEvent.type(getItems()[0], 'CS2')
      await userEvent.type(getItems()[1], 'Quake')
      await fireEvent.update(getExpires(), '2019-11-22T13:45')

      await submit()

      expect(
        await screen.findByText('form.validation.minDate'),
      ).toBeInTheDocument()
      expect(apiCreate).not.toHaveBeenCalled()
    })

    it('should create the poll with trimmed texts, emit it and close', async () => {
      apiCreate.mockResolvedValue({ id: 8 })
      const view = renderDialog()
      await screen.findByText('pages.poll.dialog.header')

      await userEvent.type(getTitle(), ' Next game? ')
      await userEvent.type(getDescription(), 'After the break ')
      await fireEvent.update(getExpires(), '2019-11-22T18:30')
      await userEvent.click(getMultiSelect())
      await userEvent.type(getItems()[0], 'CS2 ')
      await userEvent.type(getItems()[1], 'Quake')
      await submit()

      expect(apiCreate).toHaveBeenCalledOnce()
      expect(apiCreate).toHaveBeenCalledWith({
        title: 'Next game?',
        description: 'After the break',
        expires: isoDate('2019-11-22T18:30:00'),
        multiSelect: true,
        items: ['CS2', 'Quake'],
      })
      expect(view.emitted('save')).toEqual([[{ id: 8 }]])
      expect(view.emitted('update:modelValue')).toEqual([[false]])

      // the next opening starts from an empty form again
      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })
      expect(getTitle()).toHaveValue('')
      expect(
        getItems().map((item) => (item as HTMLInputElement).value),
      ).toEqual(['', ''])
    })

    it('should stay open when creating fails', async () => {
      apiCreate.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText('pages.poll.dialog.header')

      await userEvent.type(getTitle(), 'Next game?')
      await userEvent.type(getItems()[0], 'CS2')
      await userEvent.type(getItems()[1], 'Quake')
      await submit()

      expect(apiCreate).toHaveBeenCalledOnce()
      expect(view.emitted('save')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getTitle()).toHaveValue('Next game?')
    })
  })

  describe('editing', () => {
    it('should fill the form with the poll', async () => {
      renderDialog(poll)

      expect(
        await screen.findByText('pages.poll.dialog.editHeader'),
      ).toBeInTheDocument()
      expect(getTitle()).toHaveValue('Next game?')
      expect(getDescription()).toHaveValue('After the break')
      expect(getExpires()).toHaveValue('2019-11-22T16:30')
      expect(
        getItems().map((item) => (item as HTMLInputElement).value),
      ).toEqual(['CS2', 'Quake', 'Worms'])
      expect(screen.getByRole('button', { name: 'form.edit' })).toBeVisible()
    })

    it('should drop an edit a cancel discarded when the same poll opens again', async () => {
      const view = renderDialog(poll)
      await userEvent.clear(getTitle())
      await userEvent.type(getTitle(), 'Changed')

      await view.rerender({ modelValue: false, data: poll })
      await view.rerender({ modelValue: true, data: poll })

      expect(getTitle()).toHaveValue('Next game?')
    })

    it('should send the kept items with their ids and the new ones without', async () => {
      apiUpdate.mockResolvedValue({ id: 4 })
      const view = renderDialog(poll)
      await screen.findByText('pages.poll.dialog.editHeader')

      await userEvent.clear(getItems()[0])
      await userEvent.type(getItems()[0], 'Counter-Strike 2')
      await userEvent.click(getRemoveButtons()[1])
      await userEvent.click(getAddButton())
      await userEvent.type(getItems()[2], 'Unreal Tournament')
      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledWith(4, {
        title: 'Next game?',
        description: 'After the break',
        expires: poll.expires,
        multiSelect: false,
        items: [
          { id: 1, name: 'Counter-Strike 2' },
          { id: 3, name: 'Worms' },
          { name: 'Unreal Tournament' },
        ],
      })
      expect(view.emitted('edit')).toEqual([[{ id: 4 }]])
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should keep the end of a poll that ended already', async () => {
      apiUpdate.mockResolvedValue({ id: 4 })
      const closedPoll = { ...poll, expires: isoDate('2019-11-22T12:00:00') }
      renderDialog(closedPoll)
      await screen.findByText('pages.poll.dialog.editHeader')

      await submit('form.edit')

      expect(apiUpdate).toHaveBeenCalledWith(
        4,
        expect.objectContaining({ expires: closedPoll.expires }),
      )
    })

    it('should lock the multiple choice once somebody voted', async () => {
      renderDialog({ ...poll, voters: 3 })
      await screen.findByText('pages.poll.dialog.editHeader')

      expect(getMultiSelect()).toBeDisabled()
      expect(
        screen.getByText('pages.poll.dialog.multiSelectLocked'),
      ).toBeInTheDocument()
    })

    it('should leave the multiple choice open while nobody voted', async () => {
      renderDialog(poll)
      await screen.findByText('pages.poll.dialog.editHeader')

      expect(getMultiSelect()).toBeEnabled()
      expect(
        screen.queryByText('pages.poll.dialog.multiSelectLocked'),
      ).not.toBeInTheDocument()
    })

    it('should warn that removing a voted item deletes its votes', async () => {
      renderComponent(DialogPoll, {
        props: {
          modelValue: true,
          data: {
            ...poll,
            voters: 3,
            items: [
              { id: 1, name: 'CS2', votes: 2 },
              { id: 2, name: 'Quake', votes: 0 },
              { id: 3, name: 'Worms', votes: 1 },
            ],
            ownVotes: [1],
          },
        },
        global: {
          mocks: {
            $t: (key: string, params?: Record<string, unknown>) =>
              params ? `${key} ${JSON.stringify(params)}` : key,
          },
        },
      })
      await screen.findByText('pages.poll.dialog.editHeader')
      expect(
        screen.queryByTestId('poll-dialog-removed-votes'),
      ).not.toBeInTheDocument()

      // Quake has no votes, so removing it alone warns about nothing
      await userEvent.click(getRemoveButtons()[1])
      expect(
        screen.queryByTestId('poll-dialog-removed-votes'),
      ).not.toBeInTheDocument()

      await userEvent.click(getAddButton())
      await userEvent.click(getRemoveButtons()[0])
      expect(screen.getByTestId('poll-dialog-removed-votes')).toHaveTextContent(
        'pages.poll.dialog.removedVotes {"names":"CS2"}',
      )
    })

    it('should warn for any removed item while the counts are hidden', async () => {
      renderDialog({ ...poll, voters: 2 })
      await screen.findByText('pages.poll.dialog.editHeader')

      await userEvent.click(getRemoveButtons()[2])

      expect(
        screen.getByTestId('poll-dialog-removed-votes'),
      ).toBeInTheDocument()
    })

    it('should not warn while nobody voted', async () => {
      renderDialog(poll)
      await screen.findByText('pages.poll.dialog.editHeader')

      await userEvent.click(getRemoveButtons()[2])

      expect(
        screen.queryByTestId('poll-dialog-removed-votes'),
      ).not.toBeInTheDocument()
    })
  })
})
