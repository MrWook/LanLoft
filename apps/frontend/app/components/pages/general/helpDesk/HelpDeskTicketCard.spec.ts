// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
import HelpDeskTicketCard from './HelpDeskTicketCard.vue'

const openTicket: HelpDeskTicketEntry = {
  id: 1,
  category: HelpDeskCategory.HARDWARE,
  text: 'My monitor is dark',
  seat: 'B4',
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
}

const render = (
  ticket: HelpDeskTicketEntry,
  props: {
    canClaim?: boolean
    canRelease?: boolean
    canClose?: boolean
    canAddToFaq?: boolean
    isPending?: boolean
  } = {},
) =>
  renderComponent(HelpDeskTicketCard, {
    props: { canClaim: false, canClose: false, ticket, ...props },
    global: { mocks: { $t: translateWithParams } },
  })

describe('HelpDeskTicketCard', () => {
  it('shows the text, the seat and the state', () => {
    render(openTicket)

    expect(screen.getByText('My monitor is dark')).toBeInTheDocument()
    expect(screen.getByTestId('help-desk-seat')).toHaveTextContent(
      'pages.helpDesk.seat {"seat":"B4"}',
    )
    expect(screen.getByTestId('help-desk-status')).toHaveTextContent(
      'pages.helpDesk.statuses.open',
    )
    expect(screen.queryByTestId('help-desk-claimer')).not.toBeInTheDocument()
  })

  it('links to the seat on the plan', () => {
    render({ ...openTicket, currentSeat: { id: 42, label: 'B4' } })

    expect(screen.getByTestId('help-desk-seat-link')).toHaveAttribute(
      'href',
      '/general/seating?seat=42',
    )
  })

  it('shows no link without a current seat', () => {
    render(openTicket)

    expect(screen.queryByTestId('help-desk-seat-link')).not.toBeInTheDocument()
  })

  it('shows the stored and the current seat when they differ', () => {
    render({ ...openTicket, currentSeat: { id: 42, label: 'D3' } })

    expect(screen.getByTestId('help-desk-seat')).toHaveTextContent(
      'pages.helpDesk.seatMoved {"asked":"B4","now":"D3"}',
    )
  })

  it('shows the current seat alone when it is the stored one', () => {
    render({ ...openTicket, currentSeat: { id: 42, label: 'B4' } })

    expect(screen.getByTestId('help-desk-seat')).toHaveTextContent(
      'pages.helpDesk.seat {"seat":"B4"}',
    )
  })

  it('shows the thumbnail and opens it', async () => {
    render({
      ...openTicket,
      imageUrl: '/api/general/help-desk/1/image',
    })

    const thumbnail = screen.getByTestId('help-desk-thumbnail')
    expect(thumbnail).toHaveAttribute(
      'src',
      'http://localhost:3000/api/general/help-desk/1/image',
    )
    expect(screen.queryByTestId('help-desk-image-full')).toBeNull()

    await userEvent.click(screen.getByTestId('help-desk-thumbnail-open'))

    expect(await screen.findByTestId('help-desk-image-full')).toHaveAttribute(
      'src',
      'http://localhost:3000/api/general/help-desk/1/image',
    )
  })

  it('prefixes the picture with the api origin', () => {
    useRuntimeConfig().public.apiUrl = 'http://backend.test'
    render({ ...openTicket, imageUrl: '/api/general/help-desk/1/image' })

    expect(screen.getByTestId('help-desk-thumbnail')).toHaveAttribute(
      'src',
      'http://backend.test/api/general/help-desk/1/image',
    )
  })

  it('shows no thumbnail without a picture', () => {
    render(openTicket)

    expect(screen.queryByTestId('help-desk-thumbnail')).toBeNull()
  })

  it('shows the claimer of a claimed ticket', () => {
    render({
      ...openTicket,
      status: HelpDeskStatus.CLAIMED,
      claimedAt: '2019-11-22T10:05:00.000Z',
      claimer: { id: 2, displayName: 'Alyx' },
    })

    expect(screen.getByTestId('help-desk-claimer')).toHaveTextContent(
      'pages.helpDesk.claimedBy {"name":"Alyx"}',
    )
    expect(screen.getByTestId('help-desk-status')).toHaveTextContent(
      'pages.helpDesk.statuses.claimed',
    )
  })

  it('offers claim only on an open ticket with canClaim', async () => {
    const view = render(openTicket, { canClaim: true })
    await userEvent.click(screen.getByTestId('help-desk-claim'))
    expect(view.emitted().claim).toHaveLength(1)
    view.unmount()

    render(openTicket)
    expect(screen.queryByTestId('help-desk-claim')).not.toBeInTheDocument()
  })

  it('does not offer claim on a claimed ticket', () => {
    render(
      { ...openTicket, status: HelpDeskStatus.CLAIMED },
      { canClaim: true },
    )

    expect(screen.queryByTestId('help-desk-claim')).not.toBeInTheDocument()
  })

  it('offers close only with canClose and not on a closed ticket', async () => {
    const view = render(openTicket, { canClose: true })
    await userEvent.click(screen.getByTestId('help-desk-close'))
    expect(view.emitted().close).toHaveLength(1)
    view.unmount()

    render(openTicket)
    expect(screen.queryByTestId('help-desk-close')).not.toBeInTheDocument()
    document.body.innerHTML = ''

    render({ ...openTicket, status: HelpDeskStatus.CLOSED }, { canClose: true })
    expect(screen.queryByTestId('help-desk-close')).not.toBeInTheDocument()
  })

  it('offers closing into the FAQ only with canAddToFaq and canClose on a ticket that is not closed', async () => {
    const view = render(openTicket, { canClose: true, canAddToFaq: true })
    await userEvent.click(screen.getByTestId('help-desk-close-to-faq'))
    expect(view.emitted().closeToFaq).toHaveLength(1)
    view.unmount()

    render(openTicket, { canClose: true })
    expect(
      screen.queryByTestId('help-desk-close-to-faq'),
    ).not.toBeInTheDocument()
    document.body.innerHTML = ''

    render(openTicket, { canAddToFaq: true })
    expect(
      screen.queryByTestId('help-desk-close-to-faq'),
    ).not.toBeInTheDocument()
    document.body.innerHTML = ''

    render(
      { ...openTicket, status: HelpDeskStatus.CLOSED },
      { canClose: true, canAddToFaq: true },
    )
    expect(
      screen.queryByTestId('help-desk-close-to-faq'),
    ).not.toBeInTheDocument()
  })

  it('offers release only on a claimed ticket with canRelease', async () => {
    const claimed = {
      ...openTicket,
      status: HelpDeskStatus.CLAIMED,
      claimer: { id: 2, displayName: 'Alyx' },
    }
    const view = render(claimed, { canRelease: true })
    await userEvent.click(screen.getByTestId('help-desk-release'))
    expect(view.emitted().release).toHaveLength(1)
    view.unmount()

    render(claimed)
    expect(screen.queryByTestId('help-desk-release')).not.toBeInTheDocument()
    document.body.innerHTML = ''

    render(openTicket, { canRelease: true })
    expect(screen.queryByTestId('help-desk-release')).not.toBeInTheDocument()
    document.body.innerHTML = ''

    render({ ...claimed, status: HelpDeskStatus.CLOSED }, { canRelease: true })
    expect(screen.queryByTestId('help-desk-release')).not.toBeInTheDocument()
  })

  it('disables the actions of a ticket whose change is running', async () => {
    const view = render(
      { ...openTicket, status: HelpDeskStatus.CLAIMED },
      { canRelease: true, canClose: true, isPending: true },
    )

    expect(screen.getByTestId('help-desk-release')).toBeDisabled()
    expect(screen.getByTestId('help-desk-close')).toBeDisabled()
    await userEvent.click(screen.getByTestId('help-desk-release'), {
      pointerEventsCheck: 0,
    })
    expect(view.emitted().release).toBeUndefined()
  })

  it('shows the answer', () => {
    render({
      ...openTicket,
      status: HelpDeskStatus.CLOSED,
      answer: 'Check the cable',
    })

    expect(screen.getByTestId('help-desk-answer')).toHaveTextContent(
      'Check the cable',
    )
  })

  it('shows no answer for a ticket without one', () => {
    render(openTicket)

    expect(screen.queryByTestId('help-desk-answer')).not.toBeInTheDocument()
  })
})
