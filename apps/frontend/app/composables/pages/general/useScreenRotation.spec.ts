// vueuse starts its timers in the browser only
// @vitest-environment jsdom
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  customPanelId,
  isCustomPanel,
  type ScreenPanelEntry,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import {
  isCustomPanelEmpty,
  parseScreenInterval,
  parseScreenPanels,
  type ScreenPanel,
  useScreenRotation,
} from './useScreenRotation'

describe('useScreenRotation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should start on the first non-empty panel', () => {
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      (panel) => panel === 'nowNext',
    )

    expect(current.value).toBe('announcement')
  })

  it('should advance after the interval and wrap around', () => {
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'playing']),
      ref(10),
      () => false,
    )

    expect(current.value).toBe('nowNext')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('playing')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('nowNext')
  })

  it('should re-evaluate emptiness on every tick', () => {
    const emptyPanels = ref<ScreenPanelEntry[]>(['playing'])
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'playing', 'tournaments']),
      ref(10),
      (panel) => emptyPanels.value.includes(panel),
    )

    expect(current.value).toBe('nowNext')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('tournaments')
    emptyPanels.value = []
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('nowNext')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('playing')
  })

  it('should return null when every panel is empty', () => {
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'playing']),
      ref(10),
      () => true,
    )

    expect(current.value).toBeNull()
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBeNull()
  })

  it('should show a panel that fills up after every panel was empty', () => {
    const isEmpty = ref(true)
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext']),
      ref(10),
      () => isEmpty.value,
    )

    isEmpty.value = false
    vi.advanceTimersByTime(10_000)

    expect(current.value).toBe('nowNext')
  })

  it('should show data that arrives while nothing was showable at once', async () => {
    const isEmpty = ref(true)
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext']),
      ref(10),
      () => isEmpty.value,
    )

    isEmpty.value = false
    await nextTick()

    expect(current.value).toBe('nowNext')
  })

  it('should move on at once when the panel on show empties', async () => {
    const emptyPanels = ref<ScreenPanelEntry[]>([])
    const { current } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'playing']),
      ref(10),
      (panel) => emptyPanels.value.includes(panel),
    )

    emptyPanels.value = ['nowNext']
    await nextTick()

    expect(current.value).toBe('playing')
  })

  it('should keep showing the panel on show when the list changes around it', async () => {
    const panels = ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing'])
    const { current } = useScreenRotation(panels, ref(10), () => false)
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('announcement')

    panels.value = ['announcement', 'playing', 'livestream']
    await nextTick()
    expect(current.value).toBe('announcement')
    vi.advanceTimersByTime(10_000)

    expect(current.value).toBe('playing')
  })

  it('should show a panel at once and keep it its whole time', () => {
    const { current, show } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      () => false,
    )
    vi.advanceTimersByTime(4_000)

    show('playing')
    expect(current.value).toBe('playing')
    vi.advanceTimersByTime(9_000)
    expect(current.value).toBe('playing')
    vi.advanceTimersByTime(1_000)

    expect(current.value).toBe('nowNext')
  })

  it('should not show a panel that is empty or not in the list', () => {
    const { current, show } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement']),
      ref(10),
      (panel) => panel === 'announcement',
    )

    show('announcement')
    show('playing')

    expect(current.value).toBe('nowNext')
  })

  it('should start over at the first panel when the one on show left the list', async () => {
    const panels = ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing'])
    const { current } = useScreenRotation(panels, ref(10), () => false)
    vi.advanceTimersByTime(20_000)
    expect(current.value).toBe('playing')

    panels.value = ['tournaments', 'nowNext']
    await nextTick()

    expect(current.value).toBe('tournaments')
  })

  it('should pause on hold', () => {
    const { current, hold } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      () => false,
    )

    hold('announcement', new Date(Date.now() + 60_000))
    vi.advanceTimersByTime(40_000)

    expect(current.value).toBe('announcement')
  })

  it('should resume at the next panel after the time', () => {
    const { current, hold } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      () => false,
    )
    expect(current.value).toBe('nowNext')

    hold('announcement', new Date(Date.now() + 30_000))
    vi.advanceTimersByTime(30_000)

    expect(current.value).toBe('playing')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('nowNext')
  })

  it('should hold a panel that is not in the list', () => {
    const { current, hold } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'playing']),
      ref(10),
      (panel) => panel === 'announcement',
    )

    hold('announcement', new Date(Date.now() + 30_000))
    vi.advanceTimersByTime(30_000)

    expect(current.value).toBe('playing')
  })

  it('should resume at once on release and ignore the old time', () => {
    const { current, hold, release } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      () => false,
    )

    hold('announcement', new Date(Date.now() + 30_000))
    release()

    expect(current.value).toBe('playing')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('nowNext')
  })

  it('should let a second hold replace the first', () => {
    const { current, hold } = useScreenRotation(
      ref<ScreenPanel[]>(['nowNext', 'announcement', 'playing']),
      ref(10),
      () => false,
    )

    hold('announcement', new Date(Date.now() + 30_000))
    hold('announcement', new Date(Date.now() + 90_000))
    vi.advanceTimersByTime(60_000)

    expect(current.value).toBe('announcement')
    vi.advanceTimersByTime(30_000)
    expect(current.value).toBe('playing')
  })
})

describe('parseScreenInterval', () => {
  it.each([
    ['0', 5],
    ['999', 300],
    ['abc', 20],
    [undefined, 20],
    ['', 20],
    ['45', 45],
    ['7.9', 7],
  ])('should turn %j into %j', (value, expected) => {
    expect(parseScreenInterval(value)).toBe(expected)
  })
})

describe('parseScreenPanels', () => {
  it('should drop unknown ids and duplicates', () => {
    expect(parseScreenPanels('playing,foo,playing')).toEqual(['playing'])
  })

  it('should keep the order of the ids', () => {
    expect(parseScreenPanels('livestream, nowNext')).toEqual([
      'livestream',
      'nowNext',
    ])
  })

  it.each([[undefined], [''], ['foo']])(
    'should fall back to the default for %j',
    (value) => {
      expect(parseScreenPanels(value)).toEqual([
        'nowNext',
        'announcement',
        'tournaments',
        'playing',
      ])
    },
  )

  it('should keep the custom panels the list knows', () => {
    expect(
      parseScreenPanels('custom:3,playing,custom:4', new Set([3])),
    ).toEqual(['custom:3', 'playing'])
  })

  it('should keep every custom panel without a list to check against', () => {
    expect(parseScreenPanels('custom:3,custom:x,custom:3')).toEqual([
      'custom:3',
    ])
  })

  it('should fall back to the default when the list knows none of the custom panels', () => {
    expect(parseScreenPanels('custom:9', new Set([3]))).toEqual([
      'nowNext',
      'announcement',
      'tournaments',
      'playing',
    ])
  })
})

describe('custom panels in the rotation', () => {
  const panel = (fields: Partial<ScreenPanelItem> = {}): ScreenPanelItem => ({
    id: 3,
    title: 'Wi-Fi',
    markup: 'LanLoft / frag2019',
    imageUrl: null,
    showFrom: null,
    showUntil: null,
    ...fields,
  })

  // the rotation of the screen page: the custom ids of the setting checked against the loaded list and the clock
  const rotate = (
    setting: string,
    list: readonly ScreenPanelItem[],
    now: Ref<Date>,
  ) => {
    const known = new Map(list.map((item) => [item.id, item]))
    return useScreenRotation(
      ref<ScreenPanelEntry[]>(
        parseScreenPanels(setting, new Set(known.keys())),
      ),
      ref(10),
      (entry) =>
        isCustomPanel(entry)
          ? isCustomPanelEmpty(known.get(customPanelId(entry)), now.value)
          : true,
    )
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should skip an unknown custom id', () => {
    const { current } = rotate(
      'custom:9,custom:3',
      [panel()],
      ref(new Date('2019-11-22T13:00:00Z')),
    )

    expect(current.value).toBe('custom:3')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('custom:3')
  })

  it('should skip a panel outside its window', () => {
    const { current } = rotate(
      'custom:3,custom:4',
      [
        panel({ showUntil: '2019-11-22T12:00:00.000Z' }),
        panel({ id: 4, showFrom: '2019-11-22T15:00:00.000Z' }),
      ],
      ref(new Date('2019-11-22T13:00:00Z')),
    )

    expect(current.value).toBeNull()
  })

  it('should show a panel once its window starts', async () => {
    const now = ref(new Date('2019-11-22T13:00:00Z'))
    const { current } = rotate(
      'custom:3',
      [panel({ showFrom: '2019-11-22T14:00:00.000Z' })],
      now,
    )
    expect(current.value).toBeNull()

    now.value = new Date('2019-11-22T14:00:00Z')
    await nextTick()

    expect(current.value).toBe('custom:3')
  })

  it('should skip a panel without text and image', () => {
    const { current } = rotate(
      'custom:3,custom:4',
      [
        panel({ markup: '  ' }),
        panel({ id: 4, markup: null, imageUrl: '/images/hall.webp' }),
      ],
      ref(new Date('2019-11-22T13:00:00Z')),
    )

    expect(current.value).toBe('custom:4')
    vi.advanceTimersByTime(10_000)
    expect(current.value).toBe('custom:4')
  })
})
