// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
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

  it('should offer the staff a switch and name the rings while it is on', async () => {
    const view = renderComponent(SeatingLegend, {
      props: { hasOwnSeat: false, canShowRequests: true, showRequests: true },
    })

    expect(entries()).toContain('pages.seating.legend.untaken')
    expect(entries()).toContain('pages.seating.legend.claimed')

    await userEvent.click(screen.getByRole('checkbox'))

    expect(view.emitted('update:showRequests')).toEqual([[false]])
  })

  it('should name no rings while the switch is off', () => {
    renderComponent(SeatingLegend, {
      props: { hasOwnSeat: false, canShowRequests: true, showRequests: false },
    })

    expect(entries()).not.toContain('pages.seating.legend.untaken')
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('should show no switch to anyone else', () => {
    renderComponent(SeatingLegend, { props: { hasOwnSeat: false } })

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
