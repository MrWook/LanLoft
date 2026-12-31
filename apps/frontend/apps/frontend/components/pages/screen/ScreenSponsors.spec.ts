// @vitest-environment jsdom
import { defineComponent, h, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import { type SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenSponsors from './ScreenSponsors.vue'

const sponsor = (id: number, logoUrl: string | null = null): SponsorEntry => ({
  id,
  name: `Sponsor ${id}`,
  link: null,
  logoUrl,
})

describe('screen sponsors', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should show one sponsor at a time and the next after interval / count seconds', async () => {
    renderComponent(ScreenSponsors, {
      props: {
        sponsors: [sponsor(1), sponsor(2), sponsor(3)],
        screenInterval: 30,
      },
    })
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 1',
    )

    await vi.advanceTimersByTimeAsync(9_000)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 1',
    )

    await vi.advanceTimersByTimeAsync(1_000)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 2',
    )
    expect(screen.getAllByTestId('screen-sponsor-name')).toHaveLength(1)
  })

  it('should show each sponsor for at least three seconds', async () => {
    renderComponent(ScreenSponsors, {
      props: {
        sponsors: [sponsor(1), sponsor(2), sponsor(3), sponsor(4)],
        screenInterval: 5,
      },
    })

    await vi.advanceTimersByTimeAsync(2_900)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 1',
    )

    await vi.advanceTimersByTimeAsync(100)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 2',
    )
  })

  it('should show the logo, and the name as text for a sponsor without one', async () => {
    renderComponent(ScreenSponsors, {
      props: {
        sponsors: [sponsor(1, '/files/a.png'), sponsor(2)],
        screenInterval: 20,
      },
    })

    expect(screen.getByTestId('screen-sponsor-logo')).toHaveAttribute(
      'src',
      'http://localhost:3000/public/files/a.png',
    )
    expect(screen.queryByTestId('screen-sponsor-name')).not.toBeInTheDocument()

    await vi.advanceTimersByTimeAsync(10_000)

    expect(screen.queryByTestId('screen-sponsor-logo')).not.toBeInTheDocument()
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 2',
    )
  })

  it('should move on to the next sponsor when the list loses the shown one', async () => {
    const view = renderComponent(ScreenSponsors, {
      props: {
        sponsors: [sponsor(1), sponsor(2), sponsor(3)],
        screenInterval: 30,
      },
    })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 2',
    )

    await view.rerender({ sponsors: [sponsor(1), sponsor(3)] })

    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 3',
    )
  })

  it('should show nothing, without an error, when the list turns empty', async () => {
    const view = renderComponent(ScreenSponsors, {
      props: { sponsors: [sponsor(1)], screenInterval: 20 },
    })

    await view.rerender({ sponsors: [] })
    await vi.advanceTimersByTimeAsync(30_000)

    expect(screen.queryByTestId('screen-sponsor-name')).not.toBeInTheDocument()
  })

  it('should continue after the last sponsor of the previous slot when it is mounted again', async () => {
    const sponsors = Array.from({ length: 8 }, (_, id) => sponsor(id + 1))
    // the page owns the position, as it remounts the panel every slot
    const position = ref(-1)
    const Host = defineComponent({
      render: () =>
        h(ScreenSponsors, {
          sponsors,
          screenInterval: 20,
          lastShownIndex: position.value,
          onShown: (value: number) => {
            position.value = value
          },
        }),
    })
    const first = renderComponent(Host)
    // 3 seconds each, as eight sponsors do not fit the 20 seconds any better
    await vi.advanceTimersByTimeAsync(3_000 * 5)
    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 6',
    )
    first.unmount()

    renderComponent(Host)

    expect(screen.getByTestId('screen-sponsor-name')).toHaveTextContent(
      'Sponsor 7',
    )
  })
})
