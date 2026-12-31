// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { HelpDeskReplyEntry } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import translateWithParams from '~~/tests/utils/translateWithParams'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import HelpDeskPage from './help-desk.vue'

vi.mock('~/composables/utils/useApiCall')

const ticket = (
  id: number,
  overrides: Partial<HelpDeskTicketEntry> = {},
): HelpDeskTicketEntry => ({
  id,
  category: HelpDeskCategory.NETWORK,
  text: `Problem ${id}`,
  seat: 'A1',
  status: HelpDeskStatus.OPEN,
  createdAt: '2019-11-22T10:00:00.000Z',
  claimedAt: null,
  closedAt: null,
  answer: null,
  userId: 1,
  claimedName: null,
  asker: { id: 1, displayName: 'Gordon' },
  claimer: null,
  imageUrl: null,
  currentSeat: null,
  ...overrides,
})

let mineTickets: HelpDeskTicketEntry[] = []
let queueTickets: HelpDeskTicketEntry[] = []
let savedReplies: HelpDeskReplyEntry[] = []

describe('help desk page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    mineTickets = [ticket(1), ticket(2, { status: HelpDeskStatus.CLOSED })]
    queueTickets = [ticket(3)]
    savedReplies = []
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      if (options.method === 'post') {
        return { ok: true }
      }
      // The request form loads the FAQ for its suggestions.
      if (url.includes('name=faq')) {
        return { content: '' }
      }
      if (url.startsWith('/admin/help-desk-replies')) {
        return { language: 'de', replies: savedReplies }
      }
      return { tickets: url.endsWith('/mine') ? mineTickets : queueTickets }
    })
    grantPermissions('helpDeskCreate', 'helpDeskMine', 'helpDeskClose')
  })

  it('shows my requests with their state', async () => {
    await renderAsyncComponent(HelpDeskPage)

    const mine = await screen.findByTestId('help-desk-mine')
    await within(mine).findByText('Problem 1')
    const statuses = within(mine)
      .getAllByTestId('help-desk-status')
      .map((chip) => chip.textContent.trim())
    expect(statuses).toEqual([
      'pages.helpDesk.statuses.open',
      'pages.helpDesk.statuses.closed',
    ])
    expect(screen.getByTestId('help-desk-form')).toBeInTheDocument()
  })

  it('shows the queue only with helpDeskQueue', async () => {
    const view = await renderAsyncComponent(HelpDeskPage)
    await screen.findByText('Problem 1')
    expect(screen.queryByTestId('help-desk-queue')).not.toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalledWith('/general/help-desk', {})
    view.unmount()

    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    await renderAsyncComponent(HelpDeskPage)

    const queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findByText('Problem 3')
    expect(within(queue).getByTestId('help-desk-claim')).toBeInTheDocument()
  })

  it('shows my requests only with helpDeskMine', async () => {
    grantPermissions('helpDeskQueue')
    await renderAsyncComponent(HelpDeskPage)

    await within(await screen.findByTestId('help-desk-queue')).findByText(
      'Problem 3',
    )
    expect(screen.queryByTestId('help-desk-mine')).not.toBeInTheDocument()
    expect(screen.queryByText('pages.helpDesk.mine')).not.toBeInTheDocument()
  })

  it('claims a ticket of the queue', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    await renderAsyncComponent(HelpDeskPage)
    const queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findByText('Problem 3')

    await userEvent.click(within(queue).getByTestId('help-desk-claim'))

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/general/help-desk/3/claim',
        { method: 'post' },
        expect.any(String),
      )
    })
  })

  it('says that the first load failed and loads again on retry', async () => {
    grantPermissions('helpDeskMine')
    const answer = { isFailing: true }
    vi.mocked(useApiCall).mockImplementation(async () =>
      answer.isFailing ? null : { tickets: mineTickets },
    )
    await renderAsyncComponent(HelpDeskPage)

    const mine = await screen.findByTestId('help-desk-mine')
    expect(await within(mine).findByTestId('load-failed')).toHaveTextContent(
      'fetch.loadFailed',
    )
    expect(
      within(mine).queryByTestId('help-desk-mine-empty'),
    ).not.toBeInTheDocument()

    answer.isFailing = false
    await userEvent.click(within(mine).getByTestId('load-failed-retry'))

    expect(await within(mine).findByText('Problem 1')).toBeInTheDocument()
    expect(within(mine).queryByTestId('load-failed')).not.toBeInTheDocument()
  })

  it('sends one claim for a double click', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    const claim: { resolve: (value: { ok: boolean }) => void } = {
      resolve: () => undefined,
    }
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      if (options.method === 'post') {
        return await new Promise((resolve) => {
          claim.resolve = resolve
        })
      }
      return { tickets: url.endsWith('/mine') ? mineTickets : queueTickets }
    })
    await renderAsyncComponent(HelpDeskPage)
    const queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findByText('Problem 3')

    await userEvent.click(within(queue).getByTestId('help-desk-claim'))
    await userEvent.click(within(queue).getByTestId('help-desk-claim'), {
      pointerEventsCheck: 0,
    })

    expect(
      vi
        .mocked(useApiCall)
        .mock.calls.filter(([url]) => url === '/general/help-desk/3/claim'),
    ).toHaveLength(1)
    expect(within(queue).getByTestId('help-desk-claim')).toBeDisabled()
    claim.resolve({ ok: true })
  })

  it('reloads on a help desk push', async () => {
    await renderAsyncComponent(HelpDeskPage)
    await screen.findByText('Problem 1')

    mineTickets = [ticket(9)]
    publishLiveUpdate(LiveUpdateTopic.HELP_DESK)

    await screen.findByText('Problem 9')
    expect(screen.queryByText('Problem 1')).not.toBeInTheDocument()
  })

  it('reloads when someone moves on the seating plan', async () => {
    await renderAsyncComponent(HelpDeskPage)
    await screen.findByText('Problem 1')

    mineTickets = [ticket(9)]
    publishLiveUpdate(LiveUpdateTopic.SEATING)

    await screen.findByText('Problem 9')
  })

  // every group holds helpDeskClose so an asker can withdraw, but the backend lets only a handler close another's ticket
  it('offers to close a ticket of the queue only to a handler or its asker', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClose')
    useUser().user.value.userId = 1
    queueTickets = [
      ticket(3),
      ticket(4, { asker: { id: 2, displayName: 'Eli' } }),
    ]
    const view = await renderAsyncComponent(HelpDeskPage)
    let queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findByText('Problem 3')

    let cards = within(queue).getAllByTestId('help-desk-ticket')
    expect(within(cards[0]).getByTestId('help-desk-close')).toBeInTheDocument()
    expect(
      within(cards[1]).queryByTestId('help-desk-close'),
    ).not.toBeInTheDocument()
    view.unmount()

    grantPermissions(
      'helpDeskMine',
      'helpDeskQueue',
      'helpDeskClaim',
      'helpDeskClose',
    )
    await renderAsyncComponent(HelpDeskPage)
    queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findByText('Problem 4')
    cards = within(queue).getAllByTestId('help-desk-ticket')
    expect(within(cards[1]).getByTestId('help-desk-close')).toBeInTheDocument()
  })

  describe('closing a ticket', () => {
    const askClose = async () => {
      await renderAsyncComponent(HelpDeskPage)
      const mine = await screen.findByTestId('help-desk-mine')
      await within(mine).findByText('Problem 1')
      await userEvent.click(within(mine).getByTestId('help-desk-close'))

      return within(screen.getByRole('dialog'))
    }

    it('asks before closing', async () => {
      const dialog = await askClose()

      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.helpDesk.closeDialog.text',
      )
      expect(useApiCall).not.toHaveBeenCalledWith(
        '/general/help-desk/1/close',
        expect.anything(),
        expect.anything(),
      )
    })

    it('closes the ticket once confirmed', async () => {
      const dialog = await askClose()

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.helpDesk.close' }),
      )

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/general/help-desk/1/close',
          { method: 'post' },
          expect.any(String),
        )
      })
    })
  })

  describe('closing into the FAQ', () => {
    beforeEach(() => {
      grantPermissions(
        'helpDeskMine',
        'helpDeskQueue',
        'helpDeskClaim',
        'helpDeskClose',
        'faqQuestionAdd',
      )
    })

    it('does not offer it without faqQuestionAdd', async () => {
      grantPermissions(
        'helpDeskMine',
        'helpDeskQueue',
        'helpDeskClaim',
        'helpDeskClose',
      )
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')

      expect(
        screen.queryByTestId('help-desk-close-to-faq'),
      ).not.toBeInTheDocument()
    })

    it('does not offer it on the own requests', async () => {
      await renderAsyncComponent(HelpDeskPage)
      const mine = await screen.findByTestId('help-desk-mine')
      await within(mine).findByText('Problem 1')

      expect(
        within(mine).queryByTestId('help-desk-close-to-faq'),
      ).not.toBeInTheDocument()
    })

    it('opens the dialog on a ticket of the queue and closes the ticket with the answer', async () => {
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')

      await userEvent.click(within(queue).getByTestId('help-desk-close-to-faq'))
      const answer = await screen.findByLabelText(
        'pages.helpDesk.faqDialog.answer',
      )
      expect(
        screen.getByLabelText('pages.helpDesk.faqDialog.question'),
      ).toHaveValue('Problem 3')
      await userEvent.type(answer, 'Restart it')
      await userEvent.click(
        within(screen.getByTestId('dialog-wrapper')).getByRole('button', {
          name: 'pages.helpDesk.closeToFaq',
        }),
      )

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/markup/faq/questions',
          {
            method: 'post',
            body: {
              language: 'de',
              question: 'Problem 3',
              answer: 'Restart it',
            },
          },
          expect.any(String),
        )
      })
      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/general/help-desk/3/close',
          { method: 'post', body: { answer: 'Restart it' } },
          expect.any(String),
        )
      })
    })
  })

  describe('the FAQ dialog after a failed step', () => {
    beforeEach(() => {
      grantPermissions(
        'helpDeskMine',
        'helpDeskQueue',
        'helpDeskClaim',
        'helpDeskClose',
        'faqQuestionAdd',
      )
    })

    const saveToFaq = async () => {
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')
      await userEvent.click(within(queue).getByTestId('help-desk-close-to-faq'))
      await userEvent.type(
        await screen.findByLabelText('pages.helpDesk.faqDialog.answer'),
        'Restart it',
      )
      await userEvent.click(
        within(screen.getByTestId('dialog-wrapper')).getByRole('button', {
          name: 'pages.helpDesk.closeToFaq',
        }),
      )
    }

    it('keeps the dialog open when the question was not added', async () => {
      vi.mocked(useApiCall).mockImplementation(async (url, options) => {
        if (options.method === 'post') {
          return null
        }
        return { tickets: url.endsWith('/mine') ? mineTickets : queueTickets }
      })
      await saveToFaq()

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/markup/faq/questions',
          expect.anything(),
          expect.any(String),
        )
      })
      await nextTick()
      expect(useApiCall).not.toHaveBeenCalledWith(
        '/general/help-desk/3/close',
        expect.anything(),
        expect.anything(),
      )
      expect(screen.getByTestId('dialog-wrapper')).toBeInTheDocument()
    })

    it('closes the dialog when the question is in but the close failed', async () => {
      vi.mocked(useApiCall).mockImplementation(async (url, options) => {
        if (options.method === 'post') {
          return url === '/markup/faq/questions' ? { ok: true } : null
        }
        return { tickets: url.endsWith('/mine') ? mineTickets : queueTickets }
      })
      await saveToFaq()

      await waitFor(() => {
        expect(screen.queryByTestId('dialog-wrapper')).not.toBeInTheDocument()
      })
    })
  })

  describe('the saved answers', () => {
    it('shows the button only with helpDeskRepliesManage', async () => {
      const view = await renderAsyncComponent(HelpDeskPage)
      await screen.findByTestId('help-desk-mine')
      expect(
        screen.queryByTestId('help-desk-saved-answers'),
      ).not.toBeInTheDocument()
      view.unmount()

      grantPermissions('helpDeskRepliesManage')
      await renderAsyncComponent(HelpDeskPage)

      expect(
        await screen.findByTestId('help-desk-saved-answers'),
      ).toBeInTheDocument()
    })

    it('opens a dialog with the editor', async () => {
      grantPermissions('helpDeskRepliesManage')
      savedReplies = [
        {
          id: 1,
          language: 'de',
          title: 'Kabel',
          text: 'Check the cable',
          position: 0,
        },
      ]
      await renderAsyncComponent(HelpDeskPage)

      await userEvent.click(
        await screen.findByTestId('help-desk-saved-answers'),
      )

      const dialog = within(await screen.findByTestId('dialog-wrapper'))
      expect(
        await dialog.findByText('pages.helpDesk.savedAnswers.header'),
      ).toBeInTheDocument()
      expect(await dialog.findByText('Kabel')).toBeInTheDocument()
      expect(dialog.getByTestId('help-desk-reply-add')).toBeInTheDocument()
    })
  })

  describe('handing a ticket back', () => {
    beforeEach(() => {
      grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
      useUser().user.value.userId = 6
      queueTickets = [
        ticket(3, {
          status: HelpDeskStatus.CLAIMED,
          claimer: { id: 6, displayName: 'Alyx' },
        }),
        ticket(4, {
          status: HelpDeskStatus.CLAIMED,
          claimer: { id: 7, displayName: 'Barney' },
        }),
      ]
    })

    it('offers it on the own claim and on the claim of somebody else', async () => {
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')

      const cards = within(queue).getAllByTestId('help-desk-ticket')
      expect(
        within(cards[0]).getByTestId('help-desk-release'),
      ).toBeInTheDocument()
      expect(
        within(cards[1]).getByTestId('help-desk-release'),
      ).toBeInTheDocument()
    })

    it('does not offer it without the claim permission', async () => {
      grantPermissions('helpDeskMine', 'helpDeskQueue')
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')

      expect(
        within(queue).queryByTestId('help-desk-release'),
      ).not.toBeInTheDocument()
    })

    // The dialogs name the claimer, so the texts carry their parameters.
    const getCards = async () => {
      await renderAsyncComponent(HelpDeskPage, {
        global: { mocks: { $t: translateWithParams } },
      })
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 4')
      return within(queue).getAllByTestId('help-desk-ticket')
    }

    it('asks before handing back the claim of somebody else and names them', async () => {
      const cards = await getCards()

      await userEvent.click(within(cards[1]).getByTestId('help-desk-release'))

      const dialog = within(screen.getByRole('dialog'))
      expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
        'pages.helpDesk.releaseDialog.text {"name":"Barney"}',
      )
      expect(useApiCall).not.toHaveBeenCalledWith(
        '/general/help-desk/4/release',
        expect.anything(),
        expect.anything(),
      )

      await userEvent.click(
        dialog.getByRole('button', { name: 'pages.helpDesk.release' }),
      )
      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/general/help-desk/4/release',
          { method: 'post' },
          expect.any(String),
        )
      })
    })

    it('names the claimer in the dialog that closes the claim of somebody else', async () => {
      grantPermissions(
        'helpDeskMine',
        'helpDeskQueue',
        'helpDeskClaim',
        'helpDeskClose',
      )
      const cards = await getCards()

      await userEvent.click(within(cards[1]).getByTestId('help-desk-close'))

      expect(
        await screen.findByTestId('help-desk-close-claimer'),
      ).toHaveTextContent('pages.helpDesk.claimedByOther {"name":"Barney"}')
    })

    it('closes a ticket of the queue with a saved answer that stays editable', async () => {
      grantPermissions(
        'helpDeskMine',
        'helpDeskQueue',
        'helpDeskClaim',
        'helpDeskClose',
      )
      savedReplies = [
        {
          id: 1,
          language: 'de',
          title: 'Kabel',
          text: 'Check the cable',
          position: 0,
        },
      ]
      const cards = await getCards()

      await userEvent.click(within(cards[0]).getByTestId('help-desk-close'))
      await userEvent.click(
        await screen.findByLabelText('pages.helpDesk.replyPicker.label'),
      )
      await userEvent.click(await screen.findByText('Kabel'))
      const answer = screen.getByLabelText('pages.helpDesk.closeDialog.answer')
      expect(answer).toHaveValue('Check the cable')
      await userEvent.type(answer, ' twice')
      await userEvent.click(
        within(screen.getByTestId('dialog-wrapper')).getByRole('button', {
          name: 'pages.helpDesk.close',
        }),
      )

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/general/help-desk/3/close',
          { method: 'post', body: { answer: 'Check the cable twice' } },
          expect.any(String),
        )
      })
    })

    it('hands the own claim back without asking', async () => {
      await renderAsyncComponent(HelpDeskPage)
      const queue = await screen.findByTestId('help-desk-queue')
      await within(queue).findByText('Problem 3')

      const cards = within(queue).getAllByTestId('help-desk-ticket')
      await userEvent.click(within(cards[0]).getByTestId('help-desk-release'))

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith(
          '/general/help-desk/3/release',
          { method: 'post' },
          expect.any(String),
        )
      })
    })
  })

  const passwordTicket = (
    id: number,
    overrides: Partial<HelpDeskTicketEntry> = {},
  ) =>
    ticket(id, {
      category: HelpDeskCategory.PASSWORD,
      text: 'Seat A1',
      userId: null,
      claimedName: 'gordn',
      asker: { id: null, displayName: 'gordn' },
      ...overrides,
    })

  it('shows a password ticket without a found user', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    queueTickets = [passwordTicket(5)]
    await renderAsyncComponent(HelpDeskPage)

    const queue = await screen.findByTestId('help-desk-queue')
    const card = await within(queue).findByTestId('help-desk-ticket')

    expect(within(card).getByTestId('help-desk-text')).toHaveTextContent(
      'Seat A1',
    )
    expect(within(card).getByTestId('help-desk-typed-name')).toHaveTextContent(
      'pages.helpDesk.passwordRequest.typedName',
    )
    expect(within(card).getByTestId('help-desk-no-user')).toBeInTheDocument()
    expect(
      within(card).queryByTestId('help-desk-reset-password'),
    ).not.toBeInTheDocument()
  })

  it('offers the reset only to the claimer', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    useUser().user.value.userId = 6
    const found = { id: 9, displayName: 'Gordon' }
    queueTickets = [
      passwordTicket(5, {
        status: HelpDeskStatus.CLAIMED,
        userId: 9,
        asker: found,
        claimer: { id: 6, displayName: 'Me' },
      }),
      passwordTicket(6, {
        status: HelpDeskStatus.CLAIMED,
        userId: 9,
        asker: found,
        claimer: { id: 7, displayName: 'Other' },
      }),
      passwordTicket(7, { userId: 9, asker: found }),
    ]
    await renderAsyncComponent(HelpDeskPage)
    const queue = await screen.findByTestId('help-desk-queue')
    await within(queue).findAllByTestId('help-desk-ticket')

    const cards = within(queue).getAllByTestId('help-desk-ticket')
    expect(
      within(cards[0]).getByTestId('help-desk-reset-password'),
    ).toBeInTheDocument()
    expect(within(cards[0]).getByTestId('help-desk-found-user')).toBeVisible()
    expect(
      within(cards[1]).queryByTestId('help-desk-reset-password'),
    ).not.toBeInTheDocument()
    expect(
      within(cards[2]).queryByTestId('help-desk-reset-password'),
    ).not.toBeInTheDocument()
  })

  it('shows the new password once after the reset', async () => {
    grantPermissions('helpDeskMine', 'helpDeskQueue', 'helpDeskClaim')
    useUser().user.value.userId = 6
    queueTickets = [
      passwordTicket(5, {
        status: HelpDeskStatus.CLAIMED,
        userId: 9,
        asker: { id: 9, displayName: 'Gordon' },
        claimer: { id: 6, displayName: 'Me' },
      }),
    ]
    vi.mocked(useApiCall).mockImplementation(async (url, options) => {
      if (options.method === 'post') {
        return { password: 'Xk3-9fQ2' }
      }
      return { tickets: url.endsWith('/mine') ? mineTickets : queueTickets }
    })
    await renderAsyncComponent(HelpDeskPage)
    const queue = await screen.findByTestId('help-desk-queue')

    await userEvent.click(
      await within(queue).findByTestId('help-desk-reset-password'),
    )

    expect(await screen.findByTestId('reset-password-value')).toHaveTextContent(
      'Xk3-9fQ2',
    )
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/help-desk/5/reset-password',
      { method: 'post' },
      'pages.helpDesk.messages.resetPassword',
    )
  })
})
