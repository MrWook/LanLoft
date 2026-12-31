import type { Ref } from 'vue'
import {
  isTimetableActivity,
  type TimetableActivity,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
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
  type OwnSeat,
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
  const { menu, isPageActive } = useSettings()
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
      isPageActive(path, menu.value)
    )
  }
  const remindersAvailable = () => {
    return isAvailable('/gaming/timetable', 'timetableReminders')
  }
  const matchesAvailable = () => isAvailable('/gaming/tournaments')
  const dutyAvailable = () => isAvailable('/general/duty', 'dutyList')
  const boardAvailable = () => isAvailable('/general/board', 'boardList')
  const seatingAvailable = () => isAvailable('/general/seating')

  // Each source starts its request at once and is awaited together at the end. Everything that registers on the
  // component (live updates, watches, onMounted) happens before that await, which would lose the component.
  const matchesLoad = useAsyncData('weekend-matches', async () => {
    if (!matchesAvailable()) {
      return []
    }
    const payload = await $tournaments.apiCurrent()
    return payload?.ownMatches
  })
  const remindersLoad = useAsyncData('weekend-reminders', async () => {
    if (!remindersAvailable()) {
      return []
    }
    const payload = await $timetable.apiListReminders()
    return payload?.timetableIds
  })
  // The timetable is public, but only the reminded entries are shown, so it is needed with reminders only.
  // The block lists the reminded entries alone, the reminders of the tournaments are not among its reminders.
  const timetableLoad = useAsyncData('weekend-timetable', async () => {
    if (!remindersAvailable()) {
      return []
    }
    const payload = await $timetable.apiList()
    return payload ? payload.filter(isTimetableActivity) : null
  })
  // The balance shares the permission and the page of the orders, so it loads along with them and shares their gate.
  // It loads only while missing, since the balance's own subscription reloads it on a message, which should make one
  // request.
  const ordersLoad = useAsyncData('weekend-orders', async () => {
    const balanceLoad = ownBalance.loadMissing()
    const orders = await (ownBalance.isAvailable.value
      ? $orders.apiOwnOrders()
      : [])
    await balanceLoad
    return orders
  })
  const dutyLoad = useAsyncData('weekend-duty', async () => {
    if (!dutyAvailable()) {
      return []
    }
    const payload = await $duty.apiList()
    return payload?.shifts
  })
  const boardLoad = useAsyncData('weekend-board', async () => {
    if (!boardAvailable()) {
      return []
    }
    const payload = await $board.apiList()
    return payload?.posts
  })
  // Only the viewer's seat goes into the page's payload, not the whole plan it is found in. A change of the viewer
  // reloads it, see reloadForViewer.
  const seatingLoad = useAsyncData('weekend-seat', async () => {
    if (!seatingAvailable()) {
      return { seat: null }
    }
    const payload = await $seating.apiList()
    return payload && { seat: ownSeat(payload.plan, user.value.userId ?? 0) }
  })
  ownBalance.follow()

  const matchesData = useLastLoaded<TournamentMatchSummary[]>(
    matchesLoad.data,
    [],
  )
  const reminderIds = useLastLoaded<number[]>(remindersLoad.data, [])
  const timetable = useLastLoaded<TimetableActivity[]>(timetableLoad.data, [])
  const ordersData = useLastLoaded<OrderEntry[]>(ordersLoad.data, [])
  const shifts = useLastLoaded<DutyShiftEntry[]>(dutyLoad.data, [])
  const posts = useLastLoaded<BoardPostEntry[]>(boardLoad.data, [])
  const seating = useLastLoaded<{ seat: OwnSeat | null }>(seatingLoad.data, {
    seat: null,
  })

  // One call per topic instead of one array, unlike the other pages: the sources are independent, and a message
  // about another attendee's order should refetch the orders, not every route of the block.
  useLiveUpdates(LiveUpdateTopic.TOURNAMENTS, matchesLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.TIMETABLE, timetableLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.ORDERS, ordersLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.DUTY, dutyLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.BOARD, boardLoad.refresh)
  useLiveUpdates(LiveUpdateTopic.SEATING, seatingLoad.refresh)
  // Reminders are the viewer's own and publish no topic, which would make every attendee refetch theirs. The block
  // reloads them whenever it is shown again instead: after the timetable page, and when the tab comes back after one
  // was set in another tab or on another device.
  onMounted(() => {
    void remindersLoad.refresh()
  })
  const visibility = useDocumentVisibility()
  watch(visibility, (state) => {
    if (state === 'visible') {
      void remindersLoad.refresh()
    }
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
  const reloadForViewer = () => {
    clear(matchesLoad.data, matchesData, [])
    clear(remindersLoad.data, reminderIds, [])
    clear(timetableLoad.data, timetable, [])
    clear(ordersLoad.data, ordersData, [])
    clear(dutyLoad.data, shifts, [])
    clear(boardLoad.data, posts, [])
    clear(seatingLoad.data, seating, { seat: null })
    void matchesLoad.refresh()
    void remindersLoad.refresh()
    void timetableLoad.refresh()
    void ordersLoad.refresh()
    void dutyLoad.refresh()
    void boardLoad.refresh()
    void seatingLoad.refresh()
  }
  // A granted or revoked permission and a page switched on or off open or close a source without a reload, which
  // reloads only that source then. A change of the viewer reloads everything, and its gates change along with it.
  const gates = [
    [matchesAvailable, matchesLoad],
    [remindersAvailable, remindersLoad],
    [remindersAvailable, timetableLoad],
    [() => ownBalance.isAvailable.value, ordersLoad],
    [dutyAvailable, dutyLoad],
    [boardAvailable, boardLoad],
    [seatingAvailable, seatingLoad],
  ] as const
  watch(
    () => [
      user.value.userId,
      user.value.mustChangePassword,
      ...gates.map(([isOpen]) => isOpen()),
    ],
    (next, previous) => {
      if (next[0] === previous[0] && next[1] === previous[1]) {
        gates.forEach(([, load], index) => {
          if (next[index + 2] !== previous[index + 2]) {
            void load.refresh()
          }
        })
        return
      }
      reloadForViewer()
    },
  )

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
  const seat = computed(() => seating.value.seat)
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
