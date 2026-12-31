// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  SIMULATION_ACTION_NAMES,
  type SimulationStatusPayload,
} from '@repo/shared/src/api/admin/simulation/simulation.schema'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import SimulationCard from './SimulationCard.vue'

vi.mock('~/composables/utils/useApiCall')

const stopped: SimulationStatusPayload = {
  available: true,
  running: false,
  startedAt: null,
  counts: {},
  refused: 0,
  errors: 0,
}
const running: SimulationStatusPayload = {
  available: true,
  running: true,
  startedAt: '2026-10-16T18:00:00.000Z',
  counts: { checkIn: 3, unknownAction: 2 },
  refused: 4,
  errors: 1,
}

describe('SimulationCard', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    useUser().user.value.isSuper = true
  })
  afterEach(() => {
    vi.useRealTimers()
    useUser().user.value.isSuper = false
  })

  // Without a label the card shows the action's key, which the organizers can't read.
  it.each(SIMULATION_ACTION_NAMES)(
    'labels the action %s in both languages',
    (name) => {
      const labels = [
        new Map(Object.entries(en.pages.settings.simulation.actions)).get(name),
        new Map(Object.entries(de.pages.settings.simulation.actions)).get(name),
      ]

      expect(labels).toEqual([expect.any(String), expect.any(String)])
    },
  )

  it('renders nothing when unavailable', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ ...stopped, available: false })
    renderComponent(SimulationCard)
    await vi.waitFor(() => {
      expect(useApiCall).toHaveBeenCalled()
    })

    expect(screen.queryByTestId('settings-simulation')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the state without Start or Stop to anyone but a super user', async () => {
    useUser().user.value.isSuper = false
    vi.mocked(useApiCall).mockResolvedValue(running)
    renderComponent(SimulationCard)

    expect(
      await screen.findByTestId('simulation-super-only'),
    ).toBeInTheDocument()
    expect(screen.getByTestId('simulation-counts')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('still offers Stop while running with the setting off', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ ...running, available: false })
    renderComponent(SimulationCard)

    expect(
      await screen.findByRole('button', {
        name: 'pages.settings.simulation.stop',
      }),
    ).toBeInTheDocument()
  })

  it('passes every status it gets on to the page', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    const view = renderComponent(SimulationCard)
    const stop = await screen.findByRole('button', {
      name: 'pages.settings.simulation.stop',
    })

    const ended = { ...stopped, available: false }
    vi.mocked(useApiCall).mockResolvedValueOnce(ended)
    await userEvent.click(stop)

    await vi.waitFor(() => {
      expect(view.emitted('status')).toEqual([[running], [ended]])
    })
  })

  it('shows Start when stopped and calls the start route', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    renderComponent(SimulationCard)
    const start = await screen.findByRole('button', {
      name: 'pages.settings.simulation.start',
    })
    expect(
      screen.queryByRole('button', { name: 'pages.settings.simulation.stop' }),
    ).not.toBeInTheDocument()

    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    await userEvent.click(start)

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/simulation/start',
      { method: 'post' },
      'pages.settings.simulation.start',
    )
    expect(
      await screen.findByRole('button', {
        name: 'pages.settings.simulation.stop',
      }),
    ).toBeInTheDocument()
  })

  it('shows Stop and the counts when running', async () => {
    vi.mocked(useApiCall).mockResolvedValue(running)
    // only checkIn has a label
    vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation((key: string) =>
      key.endsWith('.checkIn'),
    )
    renderComponent(SimulationCard)

    expect(
      await screen.findByRole('button', {
        name: 'pages.settings.simulation.stop',
      }),
    ).toBeInTheDocument()
    expect(screen.getByTestId('simulation-counts')).toHaveTextContent(
      'pages.settings.simulation.actions.checkIn: 3',
    )
    // an action without a label falls back to its key
    expect(screen.getByTestId('simulation-counts')).toHaveTextContent(
      'unknownAction: 2',
    )
    expect(screen.getByTestId('simulation-refused')).toHaveTextContent('4')
    expect(screen.getByTestId('simulation-errors')).toHaveTextContent('1')
    expect(screen.getByTestId('simulation-started-at')).toHaveTextContent(
      'pages.settings.simulation.startedAt',
    )
  })

  it('stops polling on unmount', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false })
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    const view = renderComponent(SimulationCard)
    await vi.advanceTimersByTimeAsync(5000)
    expect(useApiCall).toHaveBeenCalledTimes(2)

    view.unmount()
    await vi.advanceTimersByTimeAsync(20000)

    expect(useApiCall).toHaveBeenCalledTimes(2)
  })

  it('disables the button while the start request is pending', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    renderComponent(SimulationCard)
    const start = await screen.findByRole('button', {
      name: 'pages.settings.simulation.start',
    })
    let finish: (value: SimulationStatusPayload) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise<SimulationStatusPayload>((resolve) => {
        finish = resolve
      }),
    )

    await userEvent.click(start)

    await vi.waitFor(() => {
      expect(start).toBeDisabled()
    })
    finish(running)
    expect(
      await screen.findByRole('button', {
        name: 'pages.settings.simulation.stop',
      }),
    ).toBeEnabled()
  })
})
