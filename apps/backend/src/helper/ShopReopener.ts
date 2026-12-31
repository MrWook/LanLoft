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
// A rearm whose settings read failed tries again after this long, as no other job would arm the timer before the next
// edit of the settings
export const SHOP_REOPENER_RETRY_MS = 60_000

interface ShopReopenerOptions {
  settings: Pick<SettingsRepository, 'findAll' | 'update' | 'change'>
  // The users who can order, whom a reopening is announced to
  findRecipientIds: () => Promise<number[]>
  notifier: Pick<Notifier, 'notify'>
  publish: (topics: LiveUpdateTopic[]) => void
  now?: () => Date
  log?: Pick<FastifyBaseLogger, 'error'>
}

const toSecond = (moment: Date) =>
  new Date(Math.floor(moment.getTime() / 1000) * 1000)

export default class ShopReopener {
  private timer: NodeJS.Timeout | null = null

  private isStarted = false

  private running?: Promise<void>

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

  // Switches the closed switch off when its time has come, and announces a window that started just now. Never
  // rejects, a failure is logged.
  public async reopen(now: Date): Promise<void> {
    const { log } = this.options
    try {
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
    } catch (error) {
      log?.error({ err: error }, 'Reopening the shop failed')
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
  // a failure arms a tick after SHOP_REOPENER_RETRY_MS instead, which reopens what came due meanwhile and arms again.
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
        if (settings.shopReopensAt !== '') {
          targets.push(new Date(settings.shopReopensAt).getTime())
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
      const delay = Math.min(
        Math.max(Math.min(...targets, Infinity) - now.getTime(), MIN_DELAY_MS),
        SHOP_REOPENER_MAX_DELAY_MS,
      )
      this.armTimer(delay)
    } catch (error) {
      this.options.log?.error({ err: error }, 'Arming the shop timer failed')
      // a call that stopped the reopener meanwhile wins, which the narrowing above cannot know across the await
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (this.isStarted) {
        this.armTimer(SHOP_REOPENER_RETRY_MS)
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
