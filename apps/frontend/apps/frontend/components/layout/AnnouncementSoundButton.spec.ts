// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { mdiVolumeHigh, mdiVolumeOff } from '@mdi/js'
import renderComponent from '~~/tests/utils/renderComponent'
import AnnouncementSoundButton from './AnnouncementSoundButton.vue'

// Storing the switch and playing the chime have their own spec, here the state is set by hand
const sound = {
  isEnabled: ref(false),
  toggle: vi.fn(),
  announce: vi.fn(),
}
vi.mock('~/composables/utils/useAnnouncementSound', () => ({
  default: () => sound,
}))

const shownIcon = () => {
  return screen
    .getByRole('button', { name: 'pages.announcements.sound' })
    .querySelector('path')
    ?.getAttribute('d')
}

describe('AnnouncementSoundButton', () => {
  beforeEach(() => {
    sound.isEnabled.value = false
  })

  it('should show a crossed-out speaker as a switch that is off', () => {
    renderComponent(AnnouncementSoundButton)

    expect(
      screen.getByRole('button', {
        name: 'pages.announcements.sound',
        pressed: false,
      }),
    ).toBeInTheDocument()
    expect(shownIcon()).toBe(mdiVolumeOff)
  })

  it('should show a sounding speaker as a switch that is on', () => {
    sound.isEnabled.value = true

    renderComponent(AnnouncementSoundButton)

    expect(
      screen.getByRole('button', {
        name: 'pages.announcements.sound',
        pressed: true,
      }),
    ).toBeInTheDocument()
    expect(shownIcon()).toBe(mdiVolumeHigh)
  })

  it('should switch the sound when clicked', async () => {
    renderComponent(AnnouncementSoundButton)

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.announcements.sound' }),
    )

    expect(sound.toggle).toHaveBeenCalledOnce()
  })
})
