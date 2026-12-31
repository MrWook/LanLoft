// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import SeatingLegend from './SeatingLegend.vue'

const entries = () =>
  screen.getAllByRole('listitem').map((entry) => entry.textContent.trim())

describe('SeatingLegend', () => {
  it('should name the colours of the free, taken, own and found seats', () => {
    renderComponent(SeatingLegend, { props: { hasOwnSeat: true } })

    expect(entries()).toEqual([
      'pages.seating.legend.free',
      'pages.seating.legend.taken',
      'pages.seating.legend.own',
      'pages.seating.legend.found',
    ])
  })

  it('should leave out the own seat for a guest', () => {
    renderComponent(SeatingLegend, { props: { hasOwnSeat: false } })

    expect(entries()).not.toContain('pages.seating.legend.own')
  })
})
