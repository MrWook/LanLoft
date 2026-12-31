import useSeatingPlans from '~/composables/pages/admin/useSeatingPlans'
import { type DraftPlan, toDraft } from '~/utils/seating/draft'
import { removedOccupiedSeats, toEditBody } from '~/utils/seating/editLayout'
import type {
  SeatingOccupant,
  SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'

type Removal = ReturnType<typeof removedOccupiedSeats>[number]
type SaveResult = 'saved' | 'confirm' | 'failed'
type SendResult = 'saved' | 'changed' | 'failed'
type LoadState = 'loading' | 'loaded' | 'notFound' | 'failed'
type OccupantOf = (seatId?: number) => SeatingOccupant | null

// the steps undo goes back, more would only hold old drafts in memory
const HISTORY_LIMIT = 100

const withOccupants = <Plan extends SeatingPlanEntry | DraftPlan>(
  plan: Plan,
  occupantOf: OccupantOf,
): Plan => ({
  ...plan,
  elements: plan.elements.map((element) => ({
    ...element,
    seats: element.seats.map((seat) => ({
      ...seat,
      occupant: occupantOf(seat.id),
    })),
  })),
})

// The editor works on a draft of the plan and stores it as a whole. `saved` is the plan as stored, against which the
// draft is compared and the seats it removes are found.
export default function useSeatingEditor(planId: number) {
  const $seatingPlans = useSeatingPlans()

  const saved = ref<SeatingPlanEntry | null>(null)
  const draft = ref<DraftPlan | null>(null)
  // A plan that doesn't exist needs no retry, a request that failed does, so the page tells them apart
  const loadState = ref<LoadState>('loading')
  // Another organizer saved the plan after the draft was started: `saved` is their plan by now, the draft still the
  // admin's, and a save overwrites theirs
  const isStale = ref(false)
  const selectedKeys = ref<string[]>([])
  // the occupants a save would unseat, which the admin is asked about
  const pendingRemovals = ref<Removal[]>([])
  // The drafts before and after the current one. A change with the merge key of the one before it (a drag, typing into
  // one field) adds no step of its own, so undo takes back the whole drag
  const past = ref<DraftPlan[]>([])
  const future = ref<DraftPlan[]>([])
  let lastMergeKey: string | null = null
  const canUndo = computed(() => past.value.length > 0)
  const canRedo = computed(() => future.value.length > 0)
  const clearHistory = () => {
    past.value = []
    future.value = []
    lastMergeKey = null
  }

  // only the layout counts, the occupants change under the editor
  const layoutOf = (plan: DraftPlan) => JSON.stringify(toEditBody(plan, []))
  const isDirty = computed(() =>
    Boolean(
      saved.value &&
      draft.value &&
      layoutOf(draft.value) !== layoutOf(toDraft(saved.value)),
    ),
  )

  const load = async () => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isNotFound: false }
    const plan = await $seatingPlans.apiGet(planId, (code) => {
      refusal.isNotFound = code === 'notFound'
      // the page says the plan doesn't exist, a toast would only repeat it
      return refusal.isNotFound
    })
    if (plan) {
      loadState.value = 'loaded'
    } else {
      loadState.value = refusal.isNotFound ? 'notFound' : 'failed'
    }
    saved.value = plan
    draft.value = plan ? toDraft(plan) : null
    selectedKeys.value = []
    pendingRemovals.value = []
    isStale.value = false
    clearHistory()
  }

  // Copies the occupants of the stored plan onto the saved one and the draft, by seat id, so the unsaved layout stays
  const refreshOccupants = async () => {
    const plan = await $seatingPlans.apiGet(planId)
    if (!plan || !saved.value || !draft.value) {
      return
    }
    const occupants = new Map<number, SeatingOccupant>()
    for (const seat of plan.elements.flatMap((element) => element.seats)) {
      if (seat.occupant) {
        occupants.set(seat.id, seat.occupant)
      }
    }
    const occupantOf = (seatId?: number) =>
      (seatId === undefined ? undefined : occupants.get(seatId)) ?? null

    saved.value = withOccupants(saved.value, occupantOf)
    draft.value = withOccupants(draft.value, occupantOf)
  }

  // a change that removes elements takes them out of the selection
  const show = (plan: DraftPlan) => {
    draft.value = plan
    selectedKeys.value = selectedKeys.value.filter((key) =>
      plan.elements.some((element) => element.key === key),
    )
  }

  const apply = (change: (plan: DraftPlan) => DraftPlan, mergeKey?: string) => {
    if (!draft.value) {
      return
    }
    if (!mergeKey || mergeKey !== lastMergeKey) {
      past.value = [...past.value, draft.value].slice(-HISTORY_LIMIT)
    }
    future.value = []
    lastMergeKey = mergeKey ?? null
    show(change(draft.value))
  }

  // The occupants change under the editor, so a draft from the history gets the ones of the current draft
  const restore = (plan: DraftPlan) => {
    const occupants = new Map<number, SeatingOccupant | null>()
    const seats =
      draft.value?.elements.flatMap((element) => element.seats) ?? []
    for (const seat of seats) {
      if (seat.id !== undefined) {
        occupants.set(seat.id, seat.occupant)
      }
    }
    lastMergeKey = null
    show(
      withOccupants(
        plan,
        (seatId) =>
          (seatId === undefined ? undefined : occupants.get(seatId)) ?? null,
      ),
    )
  }

  const undo = () => {
    const previous = past.value.at(-1)
    if (!previous || !draft.value) {
      return
    }
    past.value = past.value.slice(0, -1)
    future.value = [draft.value, ...future.value]
    restore(previous)
  }

  const redo = () => {
    const next = future.value.at(0)
    if (!next || !draft.value) {
      return
    }
    future.value = future.value.slice(1)
    past.value = [...past.value, draft.value]
    restore(next)
  }

  // a click selects one element, shift-click adds it or takes it out again
  const select = (key: string, additive: boolean) => {
    if (!additive) {
      selectedKeys.value = [key]
    } else if (selectedKeys.value.includes(key)) {
      selectedKeys.value = selectedKeys.value.filter((entry) => entry !== key)
    } else {
      selectedKeys.value = [...selectedKeys.value, key]
    }
  }

  // The draft stays when another organizer saved meanwhile, as the admin's changes would be lost otherwise. `saved`
  // becomes the stored plan, so the next save carries its version and asks about the seats it would take from them;
  // a draft that still names an element they removed is refused by the server, and the banner offers to load theirs.
  const takeStoredPlan = async () => {
    const plan = await $seatingPlans.apiGet(planId)
    if (plan) {
      saved.value = plan
    }
    pendingRemovals.value = []
    isStale.value = true
  }

  // The save carries the version the editor loaded. When another save came in since, the server refuses it
  const send = async (confirmedRemovals: Removal[]): Promise<SendResult> => {
    if (!draft.value || !saved.value) {
      return 'failed'
    }
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isChanged: false }
    const response = await $seatingPlans.apiEdit(
      planId,
      {
        ...toEditBody(
          draft.value,
          confirmedRemovals.map(({ seatId, userId }) => ({ seatId, userId })),
        ),
        version: saved.value.version,
      },
      (code) => {
        refusal.isChanged = code === 'seatingPlanChanged'
        // the banner says so
        return refusal.isChanged
      },
    )
    if (refusal.isChanged) {
      await takeStoredPlan()
      return 'changed'
    }
    if (response) {
      // the new elements and seats get their ids
      await load()
    }
    return response ? 'saved' : 'failed'
  }

  const save = async (): Promise<SaveResult> => {
    if (!saved.value || !draft.value) {
      return 'failed'
    }
    const removals = removedOccupiedSeats(saved.value, draft.value)
    if (removals.length) {
      pendingRemovals.value = removals
      return 'confirm'
    }
    const result = await send([])
    return result === 'saved' ? 'saved' : 'failed'
  }

  const pairsOf = (removals: Removal[]) =>
    removals
      .map(({ seatId, userId }) => `${seatId}:${userId}`)
      .sort()
      .join()

  // Saves unseating exactly the confirmed occupants. The server refuses the save when someone else sits on a removed
  // seat by now, then the editor asks about the occupants it finds after reloading them.
  const confirmAndSave = async (): Promise<SaveResult> => {
    if (!saved.value || !draft.value) {
      return 'failed'
    }
    const confirmed = pendingRemovals.value
    const result = await send(confirmed)
    if (result !== 'failed') {
      return result === 'saved' ? 'saved' : 'failed'
    }
    await refreshOccupants()
    // a reload of the plan during the awaits may have cleared it, which TypeScript doesn't see
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    const removals = saved.value
      ? removedOccupiedSeats(saved.value, draft.value)
      : []
    pendingRemovals.value = removals
    // Only new occupants are worth asking about at once. With the same people as confirmed, or nobody left, the save
    // failed for another reason (its toast shows) and nothing is saved here; with nobody left, the admin's next save
    // goes through without the dialog.
    return removals.length && pairsOf(removals) !== pairsOf(confirmed)
      ? 'confirm'
      : 'failed'
  }

  // Goes back to the stored plan as one step of the history, so an undo brings the changes back instead of a press of
  // the wrong button losing an evening's work
  const discard = () => {
    const stored = saved.value
    if (!stored) {
      return
    }
    apply(() => toDraft(stored))
    selectedKeys.value = []
    pendingRemovals.value = []
    // the draft is the stored plan now, so there is nothing left to overwrite
    isStale.value = false
  }

  return {
    saved,
    draft,
    loadState,
    isStale,
    selectedKeys,
    isDirty,
    load,
    refreshOccupants,
    apply,
    undo,
    redo,
    canUndo,
    canRedo,
    select,
    pendingRemovals,
    save,
    confirmAndSave,
    discard,
  }
}
