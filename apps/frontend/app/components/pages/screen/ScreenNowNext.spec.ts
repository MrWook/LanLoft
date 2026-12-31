// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type {
  TimetableActivity,
  TimetableTournament,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import ScreenNowNext from './ScreenNowNext.vue'

// UTC instants, the party is in Berlin, one hour ahead in November
const running: TimetableActivity = {
  kind: 'entry',
  id: 1,
  title: 'CS2 Tournament',
  details: 'Finals in hall A',
  start: '2019-11-22T10:00:00.000Z',
  end: '2019-11-22T15:00:00.000Z',
}
const next: TimetableActivity = {
  kind: 'entry',
  id: 2,
  title: 'Quake Duel',
  details: '',
  start: '2019-11-22T17:30:00.000Z',
  end: '2019-11-22T18:30:00.000Z',
}

// 14:00 in Berlin on the day of the entries
const now = new Date('2019-11-22T13:00:00.000Z')

describe('screen now and next', () => {
  it('should show the running entry and the next one with times in the party zone', () => {
    renderComponent(ScreenNowNext, { props: { running: [running], next, now } })

    const nowSlot = screen.getByTestId('screen-now')
    expect(within(nowSlot).getByText('pages.screen.now')).toBeInTheDocument()
    expect(within(nowSlot).getByText('CS2 Tournament')).toBeInTheDocument()
    expect(within(nowSlot).getByText('Finals in hall A')).toBeInTheDocument()
    expect(within(nowSlot).getByText('11:00 – 16:00')).toBeInTheDocument()
    const upNext = screen.getByTestId('screen-next')
    expect(within(upNext).getByText('pages.screen.next')).toBeInTheDocument()
    expect(within(upNext).getByText('Quake Duel')).toBeInTheDocument()
    expect(within(upNext).getByText('18:30 – 19:30')).toBeInTheDocument()
  })

  it('should follow the time zone setting', () => {
    useSettings().settings.value.config.timeZone = 'UTC'

    renderComponent(ScreenNowNext, { props: { running: [running], next, now } })

    expect(screen.getByText('10:00 – 15:00')).toBeInTheDocument()
  })

  it('should leave out what is not there', () => {
    renderComponent(ScreenNowNext, { props: { running: [], next, now } })

    expect(screen.queryByTestId('screen-now')).not.toBeInTheDocument()
    expect(screen.getByTestId('screen-next')).toBeInTheDocument()
  })

  it('should show every running entry', () => {
    const parallel = { ...running, id: 3, title: 'Rocket League Cup' }

    renderComponent(ScreenNowNext, {
      props: { running: [running, parallel], next, now },
    })

    const entries = screen.getAllByTestId('screen-now-entry')
    expect(entries).toHaveLength(2)
    expect(entries[0]).toHaveTextContent('CS2 Tournament')
    expect(entries[1]).toHaveTextContent('Rocket League Cup')
    expect(screen.queryByTestId('screen-now-more')).not.toBeInTheDocument()
  })

  it('should count the running entries that do not fit instead of cutting them off', () => {
    const entries = [1, 2, 3, 4, 5].map((id) => ({
      ...running,
      id,
      title: `Entry ${id}`,
    }))

    renderComponent(ScreenNowNext, { props: { running: entries, next, now } })

    expect(screen.getAllByTestId('screen-now-entry')).toHaveLength(3)
    expect(screen.queryByText('Entry 4')).not.toBeInTheDocument()
    expect(screen.getByTestId('screen-now-more')).toHaveTextContent(
      'pages.screen.more',
    )
  })

  it('should show a tournament in now and next with its start alone', () => {
    const tournament: TimetableTournament = {
      kind: 'tournament',
      tournamentId: 7,
      title: 'Rocket League Cup',
      start: '2019-11-22T13:30:00.000Z',
      checkInOpen: true,
      progress: 'notStarted',
      gameName: 'Rocket League',
    }
    const nextTournament: TimetableTournament = {
      ...tournament,
      tournamentId: 8,
      title: 'Trackmania Cup',
      start: '2019-11-22T17:00:00.000Z',
      checkInOpen: false,
      progress: 'notStarted',
      gameName: null,
    }

    renderComponent(ScreenNowNext, {
      props: { running: [tournament], next: nextTournament, now },
    })

    const nowSlot = screen.getByTestId('screen-now')
    expect(within(nowSlot).getByText('Rocket League Cup')).toBeInTheDocument()
    expect(within(nowSlot).getByText('14:30')).toBeInTheDocument()
    expect(within(nowSlot).getByText('Rocket League')).toBeInTheDocument()
    expect(
      within(nowSlot).getByText('pages.timetable.checkInOpen'),
    ).toBeInTheDocument()
    expect(within(nowSlot).getByTestId('screen-tournament')).toBeInTheDocument()
    const upNext = screen.getByTestId('screen-next')
    expect(within(upNext).getByText('Trackmania Cup')).toBeInTheDocument()
    expect(within(upNext).getByText('18:00')).toBeInTheDocument()
    expect(within(upNext).getByTestId('screen-tournament')).toBeInTheDocument()
    expect(
      within(upNext).queryByText('pages.timetable.checkInOpen'),
    ).not.toBeInTheDocument()
  })

  it('should add the day to a next entry of tomorrow', () => {
    renderComponent(ScreenNowNext, {
      props: {
        running: [],
        next: {
          ...next,
          start: '2019-11-23T08:00:00.000Z',
          end: '2019-11-23T09:00:00.000Z',
        },
        now,
      },
    })

    expect(screen.getByTestId('screen-next')).toHaveTextContent(
      'weekDayShort 2019-11-23T08:00:00.000Z 09:00 – 10:00',
    )
  })
})
