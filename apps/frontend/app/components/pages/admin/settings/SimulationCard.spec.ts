// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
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

// The start asks first in a dialog of its own, whose button has the label of the card's.
const confirmStart = async () => {
  const dialog = within(await screen.findByRole('dialog'))
  await userEvent.click(
    dialog.getByRole('button', { name: 'pages.settings.simulation.start' }),
  )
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

  // the page keeps the tab once it showed, so the card says why the simulation can't be started instead of vanishing
  it('says the simulation is switched off and offers no start', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ ...stopped, available: false })
    renderComponent(SimulationCard)
    await vi.waitFor(() => {
      expect(useApiCall).toHaveBeenCalled()
    })

    expect(screen.getByTestId('simulation-switched-off')).toHaveTextContent(
      'pages.settings.simulation.switchedOff',
    )
    expect(screen.getByTestId('simulation-state')).toHaveTextContent(
      'pages.settings.simulation.stoppedChip',
    )
    expect(screen.getByTestId('simulation-start')).toBeDisabled()
  })

  it('shows the status of the page before its own first poll', () => {
    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    renderComponent(SimulationCard, { props: { initialStatus: running } })

    expect(screen.getByTestId('simulation-state')).toHaveTextContent(
      'pages.settings.simulation.running',
    )
    expect(screen.getByTestId('simulation-counts')).toBeInTheDocument()
    expect(screen.getByTestId('simulation-last-updated')).toBeInTheDocument()
  })

  // "changes party data" alone doesn't say that everyone sees what a run creates
  it('warns that everyone sees what the simulation creates', async () => {
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    renderComponent(SimulationCard)

    expect(await screen.findByTestId('simulation-warning')).toHaveTextContent(
      'pages.settings.simulation.warning',
    )
  })

  it('shows when the status was last updated', async () => {
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    renderComponent(SimulationCard)

    expect(
      await screen.findByTestId('simulation-last-updated'),
    ).toHaveTextContent('pages.settings.simulation.lastUpdated')
    expect(
      screen.queryByTestId('simulation-poll-failed'),
    ).not.toBeInTheDocument()
  })

  it('warns when a poll failed, with the time of the last good one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false })
    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    renderComponent(SimulationCard)
    await vi.advanceTimersByTimeAsync(0)

    vi.mocked(useApiCall).mockResolvedValue(null)
    await vi.advanceTimersByTimeAsync(5000)

    const failed = screen.getByTestId('simulation-poll-failed')
    expect(failed).toHaveTextContent('pages.settings.simulation.pollFailed')
    expect(failed).toHaveClass('text-warning')
    expect(
      screen.queryByTestId('simulation-last-updated'),
    ).not.toBeInTheDocument()
    // the status of the last good poll stays
    expect(screen.getByTestId('simulation-counts')).toBeInTheDocument()
  })

  // a fresh run has counted nothing before its first tick
  it('says that no action ran yet instead of an empty list', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ ...running, counts: {} })
    renderComponent(SimulationCard)

    expect(
      await screen.findByTestId('simulation-counts-empty'),
    ).toHaveTextContent('pages.settings.simulation.noActionsYet')
    expect(screen.queryByTestId('simulation-counts')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', {
        name: 'pages.settings.simulation.actionsHeader',
      }),
    ).toBeInTheDocument()
  })

  it('says the status could not be loaded when no poll succeeded yet', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(SimulationCard)

    expect(
      await screen.findByTestId('simulation-poll-failed'),
    ).toHaveTextContent('pages.settings.simulation.pollFailedNever')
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

  it('starts only after the confirmation', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    renderComponent(SimulationCard)
    await userEvent.click(await screen.findByTestId('simulation-start'))

    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
      'pages.settings.simulation.startConfirmText',
    )
    await userEvent.click(dialog.getByRole('button', { name: 'form.cancel' }))

    expect(useApiCall).not.toHaveBeenCalledWith(
      '/admin/simulation/start',
      expect.anything(),
      expect.anything(),
    )
  })

  it('shows Start when stopped and calls the start route', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    renderComponent(SimulationCard)
    const start = await screen.findByTestId('simulation-start')
    expect(screen.getByTestId('simulation-state')).toHaveTextContent(
      'pages.settings.simulation.stoppedChip',
    )
    expect(
      screen.queryByRole('button', { name: 'pages.settings.simulation.stop' }),
    ).not.toBeInTheDocument()

    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    await userEvent.click(start)
    await confirmStart()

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
    const rows = within(screen.getByTestId('simulation-counts')).getAllByRole(
      'row',
    )
    expect(
      rows.map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent.trim()),
      ),
    ).toEqual([
      ['pages.settings.simulation.actions.checkIn:', '3'],
      // an action without a label falls back to its key
      ['unknownAction:', '2'],
    ])
    expect(screen.getByTestId('simulation-refused')).toHaveTextContent('4')
    expect(screen.getByTestId('simulation-errors')).toHaveTextContent('1')
    expect(screen.getByTestId('simulation-started-at')).toHaveTextContent(
      'pages.settings.simulation.startedAt',
    )
    expect(screen.getByTestId('simulation-state')).toHaveTextContent(
      'pages.settings.simulation.running',
    )
  })

  // stopping is the safe action, so it is not dressed as a dangerous one
  it('shows Stop as a tonal button', async () => {
    vi.mocked(useApiCall).mockResolvedValue(running)
    renderComponent(SimulationCard)

    const stop = await screen.findByTestId('simulation-stop')
    expect(stop).toHaveClass('v-btn--variant-tonal')
    expect(stop).not.toHaveClass('bg-error')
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
    const start = await screen.findByTestId('simulation-start')
    let finish: (value: SimulationStatusPayload) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise<SimulationStatusPayload>((resolve) => {
        finish = resolve
      }),
    )

    await userEvent.click(start)
    await confirmStart()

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
