// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { screen } from '@testing-library/vue'
import type {
  Presence,
  PresenceState,
} from '@repo/shared/src/api/general/chat/chat.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import usePresence from '~/composables/usePresence'
import PresenceDot from './PresenceDot.vue'

vi.mock('~/composables/usePresence')

const known = (presence: Presence | undefined) => {
  vi.mocked(usePresence).mockReturnValue({
    presenceOf: () => presence,
    onlineIds: computed(() => new Set<number>()),
  })
}

describe('PresenceDot', () => {
  beforeEach(() => {
    vi.mocked(usePresence).mockReset()
  })

  it.each<[PresenceState, string, string]>([
    ['online', 'presence-dot--online', 'presence.online'],
    ['away', 'presence-dot--away', 'presence.away'],
    ['playing', 'presence-dot--playing', 'presence.playing'],
    ['offline', 'presence-dot--offline', 'presence.offline'],
  ])('shows each colour and its text: %s', (state, className, text) => {
    known({ userId: 1, state, doNotDisturb: false })

    renderComponent(PresenceDot, { props: { userId: 1 } })

    const dot = screen.getByTestId('presence-dot')
    expect(dot).toHaveClass(className)
    expect(dot).toHaveAccessibleName(text)
    expect(screen.queryByTestId('presence-dot-mark')).not.toBeInTheDocument()
  })

  it('shows the do-not-disturb mark', () => {
    known({ userId: 1, state: 'online', doNotDisturb: true })

    renderComponent(PresenceDot, { props: { userId: 1 } })

    expect(screen.getByTestId('presence-dot-mark')).toBeInTheDocument()
    expect(screen.getByTestId('presence-dot')).toHaveAccessibleName(
      'presence.online, presence.doNotDisturb',
    )
  })

  it('shows nothing while the presence is unknown', () => {
    known(undefined)

    renderComponent(PresenceDot, { props: { userId: 1 } })

    expect(screen.queryByTestId('presence-dot')).not.toBeInTheDocument()
  })
})
