// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import type { SeatingPlanEntry } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenSeating from './ScreenSeating.vue'

const plan = (
  occupants: SeatingPlanEntry['elements'][number]['seats'][number]['occupant'][],
): SeatingPlanEntry => ({
  id: 1,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: true,
  version: 0,
  elements: [
    {
      id: 2,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 130,
      y: 160,
      widthCm: 80,
      depthCm: 180,
      seats: occupants.map((occupant, position) => ({
        id: 10 + position,
        side: SeatingSide.LEFT,
        position,
        label: `${position + 1}`,
        occupant,
      })),
    },
  ],
})

const names = () =>
  screen
    .queryAllByTestId('screen-seating-name')
    .map((element) => element.textContent.trim())

describe('screen seating', () => {
  it('should show the clan tag before the name', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          { id: 4, username: 'anna', nickname: null, clanTag: 'LAN' },
        ]),
      },
    })

    expect(names()).toEqual(['[LAN] anna'])
  })

  it('should show the nickname in place of the username', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          { id: 4, username: 'anna', nickname: 'Ace', clanTag: 'LAN' },
        ]),
      },
    })

    expect(names()).toEqual(['[LAN] Ace'])
  })

  it('should show only the name without a clan tag, with no empty brackets', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          { id: 4, username: 'anna', nickname: null, clanTag: null },
        ]),
      },
    })

    expect(names()).toEqual(['anna'])
  })

  it('should draw a free seat without a name', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          null,
          { id: 4, username: 'anna', nickname: null, clanTag: null },
        ]),
      },
    })

    expect(screen.getAllByTestId('screen-seating-seat')).toHaveLength(2)
    expect(names()).toEqual(['anna'])
  })

  it('should cut a long line off with an ellipsis and keep the tag', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          {
            id: 4,
            username: 'averyveryverylongusernameindeed',
            nickname: null,
            clanTag: 'LAN',
          },
        ]),
      },
    })

    const [text] = names()
    expect(text).toMatch(/^\[LAN\] .+…$/)
    expect(text.length).toBeLessThanOrEqual(22)
  })

  it('should fit the drawing to the plan with its viewBox', () => {
    renderComponent(ScreenSeating, {
      props: { plan: plan([]) },
    })

    expect(screen.getByRole('img', { name: 'Halle' })).toHaveAttribute(
      'viewBox',
      '-55 -55 1310 2070',
    )
  })

  it('should draw no help request marks', () => {
    renderComponent(ScreenSeating, {
      props: {
        plan: plan([
          { id: 4, username: 'anna', nickname: null, clanTag: null },
        ]),
      },
    })

    expect(document.querySelector('[class*="seat__mark"]')).toBeNull()
    expect(screen.queryByTestId(/^seat-mark/)).not.toBeInTheDocument()
  })
})
