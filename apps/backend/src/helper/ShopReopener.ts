import type { FastifyBaseLogger } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import type SettingsRepository from '../db/repository/Settings'
import type Notifier from '../services/notifications/Notifier'
import { NotificationKey } from '../services/notifications/messages'
import isShopOpen, {
  nextWindowStart,
} from '@repo/shared/src/api/admin/settings/isShopOpen'
import readShopSettings from '../services/orders/readShopSettings'

// A timer longer than a day is armed again after a day, so a changed clock or zone is never followed for long
export const SHOP_REOPENER_MAX_DELAY_MS = 86_400_000
// A timer that fires a little early finds nothing due, so the next one waits at least this long instead of spinning
const MIN_DELAY_MS = 1_000
// A window start counts as reached for this long, so a timer that fires late still announces it
const WINDOW_START_GRACE_MS = 300_000
// A failed reopening or settings read is tried again, as no other job would arm the timer before the next edit of the
// settings. The first retry waits this long and every further one of the same streak twice as long, up to
// SHOP_REOPENER_RETRY_MAX_MS, so a database that stays down is not asked every second.
export const SHOP_REOPENER_RETRY_MS = 5_000
export const SHOP_REOPENER_RETRY_MAX_MS = 300_000

interface ShopReopenerOptions {
  settings: Pick<SettingsRepository, 'findAll' | 'update' | 'change'>
  // The users who can order, whom a reopening is announced to
  findRecipientIds: () => Promise<number[]>
  notifier: Pick<Notifier, 'notify'>
  publish: (topics: LiveUpdateTopic[]) => void
  now?: () => Date
  log?: Pick<FastifyBaseLogger, 'error' | 'info'>
}

const toSecond = (moment: Date) =>
  new Date(Math.floor(moment.getTime() / 1000) * 1000)

export default class ShopReopener {
  private timer: NodeJS.Timeout | null = null

  private isStarted = false

  private running?: Promise<void>

  // The failures in a row of the reopening and the settings reads; only the first of a streak is logged
  private failures = 0

  // The last reopening failed, so what it was due for is still due and the timer waits for the retry instead
  private isReopenFailing = false

  constructor(private readonly options: ShopReopenerOptions) {}

  private now() {
    return (this.options.now ?? (() => new Date()))()
  }

  // Tells the users who can order that the shop is open again, once per reopening moment: the moment is stored with a
  // conditional update, so of two callers for the same moment (two backends, the timer and the switch) one notifies.
  // Nothing is said while the shop is still closed, the opening hours or a closed switch may keep it so; the window
  // start that opens it says it then.
  public async announceReopening(moment: Date, now: Date): Promise<void> {
    const settings = await readShopSettings(this.options.settings)
    if (!isShopOpen(settings, now, settings.timeZone)) {
      return
    }
    const isNew = await this.options.settings.change(
      'shopOpenNotifiedAt',
      toSecond(moment).toISOString(),
    )
    if (!isNew) {
      return
    }
    const recipients = await this.options.findRecipientIds()
    await this.options.notifier.notify(
      recipients,
      NotificationKey.SHOP_REOPENED,
    )
  }

  private retryDelay(): number {
    return Math.min(
      SHOP_REOPENER_RETRY_MS * 2 ** Math.max(this.failures - 1, 0),
      SHOP_REOPENER_RETRY_MAX_MS,
    )
  }

  private fail(message: string, error: unknown) {
    if (this.failures === 0) {
      this.options.log?.error({ err: error }, message)
    }
    this.failures += 1
  }

  private recover() {
    if (this.failures > 0) {
      this.options.log?.info(
        { failures: this.failures },
        'The shop timer works again',
      )
    }
    this.failures = 0
  }

  // Switches the closed switch off when its time has come, and announces a window that started just now. Never
  // rejects, a failure is logged once per streak and tried again by the timer.
  public async reopen(now: Date): Promise<void> {
    try {
      await this.reopenDue(now)
      this.isReopenFailing = false
    } catch (error) {
      this.isReopenFailing = true
      this.fail('Reopening the shop failed', error)
    }
  }

  private async reopenDue(now: Date): Promise<void> {
    const settings = await readShopSettings(this.options.settings)
    if (settings.shopClosed) {
      if (settings.shopReopensAt === '') {
        return
      }
      const reopensAt = new Date(settings.shopReopensAt)
      if (reopensAt.getTime() > now.getTime()) {
        return
      }
      // only the caller that changes the row goes on, so the counter's switch and the timer announce once
      const isSwitched = await this.options.settings.change(
        'shopClosed',
        'false',
      )
      if (!isSwitched) {
        return
      }
      await this.options.settings.update('shopClosedReason', '')
      await this.options.settings.update('shopReopensAt', '')
      this.options.publish([LiveUpdateTopic.ORDERS, LiveUpdateTopic.SETTINGS])
      await this.announceReopening(now, now)
      return
    }

    const start = nextWindowStart(
      settings.shopOpeningHours,
      new Date(now.getTime() - WINDOW_START_GRACE_MS),
      settings.timeZone,
    )
    if (start !== null && start.getTime() <= now.getTime()) {
      // A window that starts where another ends (10:00-14:00,14:00-18:00) never closed the shop, so nothing reopens
      const wasOpen = isShopOpen(
        settings,
        new Date(start.getTime() - 1),
        settings.timeZone,
      )
      // A restart inside the grace may find a window already announced, e.g. by the counter reopening the shop after
      // it closed it at the window start.
      const isAnnounced =
        settings.shopOpenNotifiedAt !== '' &&
        new Date(settings.shopOpenNotifiedAt).getTime() >=
          toSecond(start).getTime()
      if (!wasOpen && !isAnnounced) {
        await this.announceReopening(start, now)
      }
    }
  }

  private clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  private armTimer(delay: number) {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.tick()
    }, delay)
    this.timer.unref()
  }

  // Arms the timer for the earliest of the time the counter named and the next window start; a closed switch without a
  // time keeps the shop closed whatever the windows say, so only the route's next change can open it. Never rejects:
  // a failure arms a tick after the retry delay instead, which reopens what came due meanwhile and arms again.
  public async rearm(): Promise<void> {
    this.clearTimer()
    if (!this.isStarted) {
      return
    }
    try {
      const now = this.now()
      const settings = await readShopSettings(this.options.settings)
      // a call that stopped the reopener meanwhile wins, which the narrowing above cannot know across the await
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!this.isStarted) {
        return
      }
      const targets: number[] = []
      if (settings.shopClosed) {
        const reopensAt = new Date(settings.shopReopensAt).getTime()
        // An empty or unreadable time keeps the switch closed; NaN would arm a timer of 1 ms
        if (Number.isFinite(reopensAt)) {
          targets.push(reopensAt)
        }
      } else {
        const start = nextWindowStart(
          settings.shopOpeningHours,
          now,
          settings.timeZone,
        )
        if (start !== null) {
          targets.push(start.getTime())
        }
      }
      const untilTarget = Math.min(...targets, Infinity) - now.getTime()
      let delay = untilTarget
      if (this.isReopenFailing) {
        // The moment whose reopening failed is due already and would arm the timer for a second from now, so the retry
        // waits for its delay; a moment still to come may arm it sooner.
        delay =
          untilTarget > 0
            ? Math.min(untilTarget, this.retryDelay())
            : this.retryDelay()
      } else {
        this.recover()
      }
      this.armTimer(
        Math.min(Math.max(delay, MIN_DELAY_MS), SHOP_REOPENER_MAX_DELAY_MS),
      )
    } catch (error) {
      // A tick whose reopening failed already counted this try of the streak, so a database that is down doubles the
      // delay per try and not twice per try
      if (!this.isReopenFailing) {
        this.fail('Arming the shop timer failed', error)
      }
      // a call that stopped the reopener meanwhile wins, which the narrowing above cannot know across the await
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (this.isStarted) {
        this.armTimer(this.retryDelay())
      }
    }
  }

  // a tick that is still going is awaited instead of started a second time
  private async tick(): Promise<void> {
    this.running ??= (async () => {
      await this.reopen(this.now())
      await this.rearm()
    })().finally(() => {
      this.running = undefined
    })
    await this.running
  }

  // Reopens at once what came due while the app was down, then arms the timer; never rejects
  public async start(): Promise<void> {
    if (this.isStarted) {
      return
    }
    this.isStarted = true
    await this.tick()
  }

  public async stop(): Promise<void> {
    this.isStarted = false
    this.clearTimer()
    await this.running
  }
}
