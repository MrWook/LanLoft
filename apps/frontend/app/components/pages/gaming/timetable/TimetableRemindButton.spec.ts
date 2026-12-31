// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import TimetableRemindButton from './TimetableRemindButton.vue'

describe('TimetableRemindButton', () => {
  it('should offer to set the reminder while there is none', () => {
    renderComponent(TimetableRemindButton, { props: { reminded: false } })

    const bell = screen.getByTestId('timetable-remind')
    expect(bell).toHaveAccessibleName('pages.timetable.remind.set')
    expect(bell).toHaveAttribute('aria-pressed', 'false')
  })

  it('should offer to remove the reminder once it is set', () => {
    renderComponent(TimetableRemindButton, { props: { reminded: true } })

    const bell = screen.getByTestId('timetable-remind')
    expect(bell).toHaveAccessibleName('pages.timetable.remind.remove')
    expect(bell).toHaveAttribute('aria-pressed', 'true')
  })

  it('should emit toggle on a click', async () => {
    const view = renderComponent(TimetableRemindButton, {
      props: { reminded: false },
    })

    await userEvent.click(screen.getByTestId('timetable-remind'))

    expect(view.emitted('toggle')).toHaveLength(1)
  })
})
