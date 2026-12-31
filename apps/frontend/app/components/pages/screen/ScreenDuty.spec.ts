// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { DutyNowEntry } from '@repo/shared/src/api/general/duty/nowDuty.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenDuty from './ScreenDuty.vue'

const entry = (
  title: string,
  displayName: string | null,
  start: string,
  end: string,
): DutyNowEntry => ({ title, displayName, start, end })

describe('screen duty', () => {
  it('shows the running shifts and the next one', () => {
    renderComponent(ScreenDuty, {
      props: {
        running: [
          entry(
            'Bar',
            'Gordon',
            '2019-11-22T10:00:00.000Z',
            '2019-11-22T12:00:00.000Z',
          ),
          entry(
            'Entrance',
            null,
            '2019-11-22T10:00:00.000Z',
            '2019-11-22T11:00:00.000Z',
          ),
        ],
        next: entry(
          'Cleanup',
          'Alyx',
          '2019-11-22T14:00:00.000Z',
          '2019-11-22T15:30:00.000Z',
        ),
        openTickets: 0,
      },
    })

    const running = screen.getAllByTestId('screen-duty-running')
    expect(running).toHaveLength(2)
    expect(running[0]).toHaveTextContent('Bar')
    expect(running[0]).toHaveTextContent('Gordon')
    // the party zone of the specs is Europe/Berlin, the times are not UTC
    expect(running[0]).toHaveTextContent('11:00 – 13:00')
    expect(running[1]).toHaveTextContent('Entrance')
    expect(running[1]).toHaveTextContent('pages.screen.dutyOpen')

    const next = screen.getByTestId('screen-duty-next')
    expect(within(next).getByText('Cleanup')).toBeInTheDocument()
    expect(next).toHaveTextContent('Alyx')
    expect(next).toHaveTextContent('15:00 – 16:30')
  })

  it('shows nothing for a missing next shift', () => {
    renderComponent(ScreenDuty, {
      props: { running: [], next: null, openTickets: 0 },
    })

    expect(screen.queryByTestId('screen-duty-next')).not.toBeInTheDocument()
    expect(screen.queryByTestId('screen-duty-running')).not.toBeInTheDocument()
  })

  it('counts the running shifts that do not fit instead of cutting them off', () => {
    const running = [1, 2, 3, 4, 5, 6].map((index) =>
      entry(
        `Shift ${index}`,
        'Gordon',
        '2019-11-22T10:00:00.000Z',
        '2019-11-22T12:00:00.000Z',
      ),
    )

    renderComponent(ScreenDuty, {
      props: { running, next: null, openTickets: 0 },
    })

    expect(screen.getAllByTestId('screen-duty-running')).toHaveLength(4)
    expect(screen.queryByText('Shift 5')).not.toBeInTheDocument()
    expect(screen.getByTestId('screen-duty-more')).toHaveTextContent(
      'pages.screen.more',
    )
  })

  it('shows the open help requests', () => {
    renderComponent(ScreenDuty, {
      props: { running: [], next: null, openTickets: 3 },
    })

    expect(screen.getByTestId('screen-duty-help-desk')).toHaveTextContent(
      'pages.screen.helpDeskOpen',
    )
  })

  it('pluralizes the open help requests', () => {
    const $t = (key: string, params: { n: number }, count: number) =>
      `${key} ${params.n} ${count === 1 ? 'singular' : 'plural'}`
    const render = (openTickets: number) =>
      renderComponent(ScreenDuty, {
        props: { running: [], next: null, openTickets },
        global: { mocks: { $t } },
      })

    const one = render(1)
    expect(screen.getByTestId('screen-duty-help-desk')).toHaveTextContent(
      'pages.screen.helpDeskOpen 1 singular',
    )
    one.unmount()
    render(2)
    expect(screen.getByTestId('screen-duty-help-desk')).toHaveTextContent(
      'pages.screen.helpDeskOpen 2 plural',
    )
  })

  it('hides them at 0', () => {
    renderComponent(ScreenDuty, {
      props: { running: [], next: null, openTickets: 0 },
    })

    expect(
      screen.queryByTestId('screen-duty-help-desk'),
    ).not.toBeInTheDocument()
  })
})
