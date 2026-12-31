// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  FoodRunPerson,
  GetFoodRunResponse,
} from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import FoodRunSummary from './FoodRunSummary.vue'

const person = (
  userId: number,
  displayName: string,
  overrides: Partial<FoodRunPerson> = {},
): FoodRunPerson => ({
  userId,
  displayName,
  payment: FoodRunPayment.CASH,
  share: 0,
  chargedAmount: 0,
  paidAt: null,
  lines: [],
  ...overrides,
})

const createRun = (
  overrides: Partial<GetFoodRunResponse> = {},
): GetFoodRunResponse => ({
  id: 5,
  title: 'Pizza',
  description: '',
  deadline: '2026-11-24T19:00:00.000Z',
  status: FoodRunStatus.ORDERED,
  host: { id: 1, displayName: 'Gordon' },
  orderedAt: '2026-11-24T19:05:00.000Z',
  deliveredAt: null,
  canManage: false,
  menu: [
    { id: 11, name: 'Margherita', price: 950, addedByUserId: null },
    { id: 12, name: 'Salami', price: 1100, addedByUserId: null },
  ],
  // The server sorts the people by name, the summary keeps its order.
  people: [
    person(3, 'Zoe', {
      payment: FoodRunPayment.BALANCE,
      share: 1900,
      chargedAmount: 1900,
      lines: [
        {
          id: 1,
          menuItemId: 11,
          name: 'Margherita',
          price: 950,
          quantity: 2,
          note: 'extra basil',
        },
      ],
    }),
    person(1, 'Gordon', {
      share: 1100,
      lines: [
        {
          id: 2,
          menuItemId: 12,
          name: 'Salami',
          price: 1100,
          quantity: 1,
          note: '',
        },
      ],
    }),
    person(2, 'Anna', {
      share: 950,
      paidAt: '2026-11-24T19:30:00.000Z',
      lines: [
        {
          id: 3,
          menuItemId: 11,
          name: 'Margherita',
          price: 950,
          quantity: 1,
          note: '',
        },
      ],
    }),
    person(4, 'Bob', {
      payment: FoodRunPayment.BALANCE,
      share: 1100,
      lines: [
        {
          id: 4,
          menuItemId: 12,
          name: 'Salami',
          price: 1100,
          quantity: 1,
          note: 'no onions',
        },
      ],
    }),
  ],
  itemTotals: [
    {
      menuItemId: 11,
      name: 'Margherita',
      quantity: 3,
      notes: ['extra basil'],
    },
    { menuItemId: 12, name: 'Salami', quantity: 2, notes: ['no onions'] },
  ],
  total: 5050,
  restaurant: null,
  ...overrides,
})

const payment = 'pages.foodRuns.summary.payment'

describe('FoodRunSummary', () => {
  it('the summary lists people in the given order with their shares', () => {
    renderComponent(FoodRunSummary, { props: { run: createRun() } })

    const people = screen.getAllByTestId('food-run-person')
    expect(
      people.map(
        (row) => within(row).getByTestId('food-run-person-name').textContent,
      ),
    ).toEqual(['Zoe', 'Gordon', 'Anna', 'Bob'])
    expect(
      within(people[0]).getByTestId('food-run-person-share'),
    ).toHaveTextContent('currency 19')
    expect(
      within(people[0]).getByTestId('food-run-person-line'),
    ).toHaveTextContent('2 × Margherita')
    expect(
      within(people[0]).getByTestId('food-run-person-line'),
    ).toHaveTextContent('extra basil')

    // Charged from the balance, the host's own lines, paid in cash, and a balance payer who fell back to cash.
    expect(
      people.map(
        (row) => within(row).getByTestId('food-run-person-payment').textContent,
      ),
    ).toEqual([
      `${payment}.charged`,
      `${payment}.host`,
      `${payment}.cashPaid`,
      `${payment}.cashOpen`,
    ])
    expect(screen.getByTestId('food-run-summary-total')).toHaveTextContent(
      'currency 50.5',
    )
  })

  it('lists what to order from the shop with the notes', () => {
    renderComponent(FoodRunSummary, { props: { run: createRun() } })

    const items = screen.getAllByTestId('food-run-item-total')
    expect(items[0]).toHaveTextContent('3 × Margherita')
    expect(items[0]).toHaveTextContent('extra basil')
    expect(items[1]).toHaveTextContent('2 × Salami')
    expect(items[1]).toHaveTextContent('no onions')
  })

  it('tells a balance payer of an open run and a refund of a canceled one apart', async () => {
    const view = renderComponent(FoodRunSummary, {
      props: {
        run: createRun({
          status: FoodRunStatus.OPEN,
          people: [person(4, 'Bob', { payment: FoodRunPayment.BALANCE })],
        }),
      },
    })
    expect(screen.getByTestId('food-run-person-payment')).toHaveTextContent(
      `${payment}.balance`,
    )

    await view.rerender({
      run: createRun({
        status: FoodRunStatus.CANCELED,
        people: [
          person(4, 'Bob', {
            payment: FoodRunPayment.BALANCE,
            chargedAmount: 1100,
          }),
        ],
      }),
    })
    expect(screen.getByTestId('food-run-person-payment')).toHaveTextContent(
      `${payment}.refunded`,
    )
  })

  it('names the cash a canceled run has to hand back and offers no marking', () => {
    renderComponent(FoodRunSummary, {
      props: {
        run: createRun({
          status: FoodRunStatus.CANCELED,
          people: [
            person(2, 'Anna', { paidAt: '2026-11-24T19:30:00.000Z' }),
            person(4, 'Bob'),
          ],
        }),
        canMarkPaid: true,
      },
    })

    const states = screen.getAllByTestId('food-run-person-payment')
    expect(states[0]).toHaveTextContent(`${payment}.cashHandBack`)
    // Bob paid nothing, so nothing is owed either way.
    expect(states[1].textContent?.trim()).toBe('')
    expect(screen.queryByTestId('food-run-mark-paid')).toBeNull()
  })

  it('offers to mark a cash share paid only when asked to', async () => {
    const view = renderComponent(FoodRunSummary, {
      props: { run: createRun() },
    })
    expect(screen.queryByTestId('food-run-mark-paid')).toBeNull()

    await view.rerender({ run: createRun(), canMarkPaid: true })

    // Anna paid already, Bob still owes, Zoe was charged and Gordon is the host.
    const buttons = screen.getAllByTestId('food-run-mark-paid')
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'pages.foodRuns.summary.markUnpaid',
      'pages.foodRuns.summary.markPaid',
    ])
    await userEvent.click(buttons[1])
    await userEvent.click(buttons[0])

    expect(
      view
        .emitted<[FoodRunPerson, boolean]>('paid')
        .map(([entry, paid]) => [entry.userId, paid]),
    ).toEqual([
      [4, true],
      [2, false],
    ])
  })
})
