// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import NotificationCard from './NotificationCard.vue'

// Subscribing has its own spec, here the state is set by hand
const supported = ref(true)
const insecure = ref(false)
const optIn = {
  checked: ref(true),
  supported: computed(() => supported.value),
  insecure: computed(() => insecure.value),
  enabled: ref(false),
  pushAvailable: ref(false),
  blocked: ref(false),
  enable: vi.fn(),
  disable: vi.fn(),
  notify: vi.fn(),
}
const chatSound = { isEnabled: ref(true), toggle: vi.fn(), ping: vi.fn() }
vi.mock('~/composables/utils/useChatSound', () => ({
  default: () => chatSound,
}))
vi.mock('~/composables/utils/useNotificationOptIn', () => ({
  default: () => optIn,
}))

const pushSwitch = () =>
  screen.getByRole('checkbox', { name: 'pages.profile.notifications.label' })

describe('NotificationCard', () => {
  beforeEach(() => {
    chatSound.isEnabled.value = true
    chatSound.toggle.mockReset()
    optIn.checked.value = true
    supported.value = true
    insecure.value = false
    optIn.enabled.value = false
    optIn.pushAvailable.value = false
    optIn.blocked.value = false
    optIn.enable.mockReset()
    optIn.disable.mockReset()
  })

  // The server can't know what the browser offers, so the browser's first render shows nothing either
  it('should show neither the switch nor a hint until the browser was checked', () => {
    optIn.checked.value = false
    renderComponent(NotificationCard)

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(
      screen.queryByText('pages.profile.notifications.unsupported'),
    ).not.toBeInTheDocument()
  })

  it('should show a switch that is off', () => {
    renderComponent(NotificationCard)

    expect(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.label',
      }),
    ).not.toBeChecked()
  })

  it('should enable the notifications when the switch is turned on', async () => {
    renderComponent(NotificationCard)

    await userEvent.click(pushSwitch())

    expect(optIn.enable).toHaveBeenCalledOnce()
    expect(optIn.disable).not.toHaveBeenCalled()
  })

  it('should disable the notifications when the switch is turned off', async () => {
    optIn.enabled.value = true
    renderComponent(NotificationCard)

    await userEvent.click(pushSwitch())

    expect(optIn.disable).toHaveBeenCalledOnce()
    expect(optIn.enable).not.toHaveBeenCalled()
  })

  it('should hide the switch where Notification is unsupported', () => {
    supported.value = false
    renderComponent(NotificationCard)

    expect(
      screen.queryByRole('checkbox', {
        name: 'pages.profile.notifications.label',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('pages.profile.notifications.unsupported'),
    ).toBeInTheDocument()
  })

  it('should disable the switch and explain when the browser blocks the notifications', () => {
    optIn.blocked.value = true
    renderComponent(NotificationCard)

    expect(pushSwitch()).toBeDisabled()
    expect(
      screen.getByText('pages.profile.notifications.blocked'),
    ).toBeInTheDocument()
  })

  it('should say that notifications arrive in the closed tab when push is available', () => {
    optIn.enabled.value = true
    optIn.pushAvailable.value = true
    renderComponent(NotificationCard)

    expect(
      screen.getByText('pages.profile.notifications.push'),
    ).toBeInTheDocument()
  })

  it('should tell that notifications need HTTPS instead of calling the browser unsupported', () => {
    supported.value = false
    insecure.value = true
    renderComponent(NotificationCard)

    expect(
      screen.queryByRole('checkbox', {
        name: 'pages.profile.notifications.label',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('pages.profile.notifications.insecure'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('pages.profile.notifications.unsupported'),
    ).not.toBeInTheDocument()
  })

  it('should show the chat sound switch on, also where Notification is unsupported', () => {
    supported.value = false
    renderComponent(NotificationCard)

    expect(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.chatSound',
      }),
    ).toBeChecked()
  })

  it('the switch on the notification card toggles the chat sound', async () => {
    renderComponent(NotificationCard)

    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.chatSound',
      }),
    )

    expect(chatSound.toggle).toHaveBeenCalledOnce()
    expect(optIn.enable).not.toHaveBeenCalled()
  })
})
