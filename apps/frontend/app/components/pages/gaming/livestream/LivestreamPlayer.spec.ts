// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import flvjs from 'flv.js'
import renderComponent from '~~/tests/utils/renderComponent'
import LivestreamPlayer from './LivestreamPlayer.vue'

const { flvPlayer, createPlayer, getFeatureList, applyLoggingConfig } =
  vi.hoisted(() => {
    const player = {
      on: vi.fn(),
      attachMediaElement: vi.fn(),
      load: vi.fn(),
      destroy: vi.fn(),
    }
    return {
      flvPlayer: player,
      createPlayer: vi.fn(() => player),
      getFeatureList: vi.fn(() => ({ mseLiveFlvPlayback: true })),
      applyLoggingConfig: vi.fn(),
    }
  })

vi.mock('flv.js', () => ({
  default: {
    createPlayer,
    getFeatureList,
    LoggingControl: { applyConfig: applyLoggingConfig },
    Events: { ERROR: 'error' },
  },
}))

const url = 'http://stream.lan/live/lanloft.flv'

const renderPlayer = () => renderComponent(LivestreamPlayer, { props: { url } })

// the app's Vuetify has ssr: true, where VVideo's own autoplay never runs
const renderAutoplayingPlayer = () =>
  renderComponent(LivestreamPlayer, {
    props: { url, autoplay: true },
    vuetify: { ssr: true },
  })

const video = () => document.querySelector('video')!

// the play button VVideo shows before the stream was loaded
const pressPlay = async () => {
  await userEvent.click(screen.getByRole('button'))
  await waitFor(() => {
    expect(flvPlayer.load).toHaveBeenCalled()
  })
}

// what flv.js calls when it cannot load the stream
const failToLoad = async () => {
  const [, onError] = flvPlayer.on.mock.calls.find(
    ([event]) => event === flvjs.Events.ERROR,
  ) as [string, () => void]
  onError()
  await screen.findByText('pages.livestream.offline')
}

describe('LivestreamPlayer', () => {
  let play: MockInstance<HTMLMediaElement['play']>

  beforeEach(() => {
    // jsdom cannot play videos
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue()
  })

  it('should not load the stream before the viewer presses play', async () => {
    renderPlayer()

    await vi.dynamicImportSettled()

    expect(createPlayer).not.toHaveBeenCalled()
    expect(document.querySelector('video')).toBeNull()
  })

  it('should play the live stream in the video element', async () => {
    renderPlayer()

    await pressPlay()

    expect(createPlayer).toHaveBeenCalledExactlyOnceWith(
      { type: 'flv', isLive: true, url },
      { enableStashBuffer: false, autoCleanupSourceBuffer: true },
    )
    expect(flvPlayer.attachMediaElement).toHaveBeenCalledExactlyOnceWith(
      video(),
    )
  })

  it('should play with sound', async () => {
    renderPlayer()

    await pressPlay()

    expect(video().volume).toBe(1)
  })

  it('should start muted without a press on play when it autoplays', async () => {
    renderAutoplayingPlayer()

    await waitFor(() => {
      expect(flvPlayer.load).toHaveBeenCalled()
    })

    expect(flvPlayer.attachMediaElement).toHaveBeenCalledExactlyOnceWith(
      video(),
    )
    expect(video().muted).toBe(true)
  })

  it('should start playing once the video is loaded when it autoplays', async () => {
    renderAutoplayingPlayer()
    await waitFor(() => {
      expect(flvPlayer.load).toHaveBeenCalled()
    })

    await fireEvent(video(), new Event('loadeddata'))

    await waitFor(() => {
      expect(play).toHaveBeenCalled()
    })
  })

  it('should keep the console free of the debug output of flv.js', async () => {
    renderPlayer()

    await pressPlay()

    expect(applyLoggingConfig).toHaveBeenCalledWith({
      enableInfo: false,
      enableDebug: false,
      enableVerbose: false,
    })
  })

  it('should tell the viewer when the stream cannot be loaded', async () => {
    renderPlayer()
    await pressPlay()

    await failToLoad()

    expect(screen.getByText('pages.livestream.offline')).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'pages.livestream.retry' }),
    ).toBeVisible()
  })

  it('should tell its page that the stream is offline', async () => {
    const view = renderPlayer()
    await pressPlay()

    await failToLoad()

    expect(view.emitted('offline')).toHaveLength(1)
  })

  it('should offer no retry on a player that autoplays, nobody presses it there', async () => {
    renderAutoplayingPlayer()
    await waitFor(() => {
      expect(flvPlayer.load).toHaveBeenCalled()
    })

    await failToLoad()

    expect(
      screen.queryByRole('button', { name: 'pages.livestream.retry' }),
    ).toBeNull()
  })

  it('should tell the viewer when the stream has ended', async () => {
    renderPlayer()
    await pressPlay()

    await fireEvent(video(), new Event('ended'))

    expect(
      await screen.findByText('pages.livestream.offline'),
    ).toBeInTheDocument()
  })

  it('should start over and play right away when the viewer tries again', async () => {
    renderPlayer()
    await pressPlay()
    await failToLoad()
    const failedVideo = video()

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.livestream.retry' }),
    )

    await waitFor(() => {
      expect(createPlayer).toHaveBeenCalledTimes(2)
    })
    expect(flvPlayer.destroy).toHaveBeenCalledOnce()
    expect(video()).not.toBe(failedVideo)
    expect(flvPlayer.attachMediaElement).toHaveBeenLastCalledWith(video())
    expect(screen.queryByText('pages.livestream.offline')).toBeNull()
    await fireEvent(video(), new Event('loadeddata'))
    await waitFor(() => {
      expect(play).toHaveBeenCalled()
    })
  })

  it.each([
    ['a playing stream', async () => undefined],
    ['a failed stream', failToLoad],
  ])(
    'should start %s over on the new url when the setting changes',
    async (_, before) => {
      const view = renderPlayer()
      await pressPlay()
      await before()
      const newUrl = 'http://stream.lan/live/other.flv'

      await view.rerender({ url: newUrl })

      await waitFor(() => {
        expect(createPlayer).toHaveBeenCalledTimes(2)
      })
      expect(createPlayer).toHaveBeenLastCalledWith(
        { type: 'flv', isLive: true, url: newUrl },
        { enableStashBuffer: false, autoCleanupSourceBuffer: true },
      )
      expect(screen.queryByText('pages.livestream.offline')).toBeNull()
    },
  )

  it('should load nothing on a new url before the viewer presses play', async () => {
    const view = renderPlayer()

    await view.rerender({ url: 'http://stream.lan/live/other.flv' })
    await vi.dynamicImportSettled()

    expect(createPlayer).not.toHaveBeenCalled()
    expect(document.querySelector('video')).toBeNull()
  })

  it('should tell the viewer when the browser cannot play the stream', async () => {
    getFeatureList.mockReturnValueOnce({ mseLiveFlvPlayback: false })
    renderPlayer()

    await userEvent.click(screen.getByRole('button'))

    expect(
      await screen.findByText('pages.livestream.notSupported'),
    ).toBeInTheDocument()
    expect(createPlayer).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: 'pages.livestream.retry' }),
    ).toBeNull()
  })

  it.each([
    ['jump back to live after a pause', 10, 29],
    ['keep its place close to live', 28, 28],
  ])('should %s when it resumes', async (_, currentTime, expectedTime) => {
    renderPlayer()
    await pressPlay()
    Object.defineProperty(video(), 'buffered', {
      value: { length: 1, start: () => 0, end: () => 30 },
    })
    Object.defineProperty(video(), 'currentTime', {
      value: currentTime,
      writable: true,
    })

    await fireEvent(video(), new Event('play'))

    expect(video().currentTime).toBe(expectedTime)
  })

  it('should stop loading the stream when the viewer leaves', async () => {
    const view = renderPlayer()
    await pressPlay()

    view.unmount()

    expect(flvPlayer.destroy).toHaveBeenCalledOnce()
  })
})
