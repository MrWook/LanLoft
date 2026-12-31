import type { Ref } from 'vue'
import type { TimetableEntry } from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import type { TournamentMatchSummary } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { DutyShiftEntry } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  nextOwnShift,
  openOrders,
  ownLoans,
  ownSeat,
  upcomingReminders,
  type SeatingPlan,
} from '~/components/pages/general/weekend/myWeekend'
import useTimetable from '~/composables/pages/gaming/useTimetable'
import useTournaments from '~/composables/pages/gaming/useTournaments'
import useBoard from '~/composables/pages/general/useBoard'
import useDuty from '~/composables/pages/general/useDuty'
import useOrders from '~/composables/pages/general/useOrders'
import useOwnBalance from '~/composables/pages/general/useOwnBalance'
import useSeating from '~/composables/pages/general/useSeating'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import pollInterval from '~/utils/pollInterval'

// The viewer's own part of the weekend for the home page. Every source comes from the route its own page loads, with
// that page's permission and active state, so the block shows nothing the viewer could not open there.
export default async function useMyWeekend() {
  const { user } = useUser()
  const { settings, isPageActive } = useSettings()
  const $permissions = usePermissions()
  const $tournaments = useTournaments()
  const $timetable = useTimetable()
  const $orders = useOrders()
  const $duty = useDuty()
  const $board = useBoard()
  const $seating = useSeating()
  const ownBalance = useOwnBalance()

  // A source the viewer may not see counts as empty and is not requested, like on the orders page. Every source counts
  // as empty while the viewer has to change the password: the backend refuses everything but that change until then,
  // and the toast of that refusal would cover the one of the login.
  const isAvailable = (path: string, routeName?: string) => {
    return (
      Boolean(user.value.userId) &&
      !user.value.mustChangePassword &&
      (routeName === undefined ||
        $permissions.checkPermissionByRouteName(routeName)) &&
      isPageActive(path, settings.value.menu)
    )
  }
  const remindersAvailable = () => {
    return isAvailable('/gaming/timetable', 'timetableReminders')
  }

  // Each source starts its request at once and is awaited together at the end. Everything that registers on the
  // component (live updates, watches, onMounted) happens before that await, which would lose the component.
  const matchesLoad = useAsyncData('weekend-matches', async () => {
    if (!isAvailable('/gaming/tournaments')) {
      return []
    }
    const payload = await $tournaments.apiCurrent()
    return payload?.ownMatches
  })
  const remindersLoad = useAsyncData('weekend-reminders', async () => {
    return remindersAvailable() ? await $timetable.apiListReminders() : []
  })
  // The timetable is public, but only the reminded entries are shown, so it is needed with reminders only.
  const timetableLoad = useAsyncData('weekend-timetable', async () => {
    return remindersAvailable() ? await $timetable.apiList() : []
  })
  // The balance shares the permission and the page of the orders, so it loads along with them and shares their gate.
  // It loads only while missing, since the balance's own subscription reloads it on a message, which should make one
  // request.
  const ordersLoad = useAsyncData('weekend-orders', async () => {
    const balanceLoad = ownBalance.loadMissing()
    const orders = ownBalance.isAvailable.value
      ? await $orders.apiOwnOrders()
      : []
    await balanceLoad
    return orders
  })
  const dutyLoad = useAsyncData('weekend-duty', async () => {
    if (!isAvailable('/general/duty', 'dutyList')) {
      return []
    }
    const payload = await $duty.apiList()
    return payload?.shifts
  })
  const boardLoad = useAsyncData('weekend-board', async () => {
    if (!isAvailable('/general/board', 'boardList')) {
      return []
    }
    const payload = await $board.apiList()
    return payload?.posts
  })
  const seatingLoad = useAsyncData('weekend-seating', async () => {
    if (!isAvailable('/general/seating')) {
      return { plan: null }
    }
    return await $seating.apiList()
  })
  ownBalance.follow()

  const matchesData = useLastLoaded<TournamentMatchSummary[]>(
    matchesLoad.data,
    [],
  )
  const reminderIds = useLastLoaded<number[]>(remindersLoad.data, [])
  const timetable = useLastLoaded<TimetableEntry[]>(timetableLoad.data, [])
  const ordersData = useLastLoaded<OrderEntry[]>(ordersLoad.data, [])
  const shifts = useLastLoaded<DutyShiftEntry[]>(dutyLoad.data, [])
  const posts = useLastLoaded<BoardPostEntry[]>(boardLoad.data, [])
  const seating = useLastLoaded<{ plan: SeatingPlan | null }>(
    seatingLoad.data,
    { plan: null },
  )

  // One call per topic instead of one array, unlike the other pages: the sources are independent, and a message
  // about another attendee's order should refetch the orders, not every route of the block.
  useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, matchesLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.TIMETABLE, timetableLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.ORDERS, ordersLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.DUTY, dutyLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.BOARD, boardLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.SEATING, seatingLoad.refresh)
  // Reminders publish no topic, so the block reloads them whenever it is shown again, e.g. after the timetable page.
  onMounted(() => {
    void remindersLoad.refresh()
  })

  // Logging in and out happens without a reload: the rows of the previous viewer go at once, in case loading the
  // next viewer's fails. Changing the password clears the flag without a reload either, and the sources load then.
  const clear = <Data>(
    data: Ref<Data | null | undefined>,
    shown: Ref<Data>,
    empty: Data,
  ) => {
    data.value = undefined
    shown.value = empty
  }
  watch([() => user.value.userId, () => user.value.mustChangePassword], () => {
    clear(matchesLoad.data, matchesData, [])
    clear(remindersLoad.data, reminderIds, [])
    clear(timetableLoad.data, timetable, [])
    clear(ordersLoad.data, ordersData, [])
    clear(dutyLoad.data, shifts, [])
    clear(boardLoad.data, posts, [])
    clear(seatingLoad.data, seating, { plan: null })
    void matchesLoad.refresh()
    void remindersLoad.refresh()
    void timetableLoad.refresh()
    void ordersLoad.refresh()
    void dutyLoad.refresh()
    void boardLoad.refresh()
    void seatingLoad.refresh()
  })

  // An ended shift or entry leaves the block on the clock, without a refetch.
  const now = useNow({
    scheduler: (callback) => useIntervalFn(callback, pollInterval),
  })
  const userId = computed(() => user.value.userId ?? 0)

  const matches = computed(() => matchesData.value)
  const reminders = computed(() =>
    upcomingReminders(timetable.value, new Set(reminderIds.value), now.value),
  )
  const orders = computed(() => openOrders(ordersData.value))
  const balance = computed(() => ownBalance.balance.value)
  const showBalance = computed(() => ownBalance.isShown.value)
  const shift = computed(() =>
    nextOwnShift(shifts.value, userId.value, now.value),
  )
  const loans = computed(() => ownLoans(posts.value, userId.value))
  const seat = computed(() => ownSeat(seating.value.plan, userId.value))
  const isEmpty = computed(
    () =>
      matches.value.length === 0 &&
      reminders.value.length === 0 &&
      orders.value.length === 0 &&
      !showBalance.value &&
      shift.value === null &&
      loans.value.borrowed.length === 0 &&
      loans.value.lent.length === 0 &&
      seat.value === null,
  )

  // The requests already run side by side, so awaiting them one after another waits only as long as the slowest.
  await matchesLoad
  await remindersLoad
  await timetableLoad
  await ordersLoad
  await dutyLoad
  await boardLoad
  await seatingLoad

  return {
    matches,
    reminders,
    orders,
    balance,
    showBalance,
    shift,
    loans,
    seat,
    isEmpty,
  }
}
