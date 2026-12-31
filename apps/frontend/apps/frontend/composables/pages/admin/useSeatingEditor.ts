import useSeatingPlans from '~/composables/pages/admin/useSeatingPlans'
import { type DraftPlan, toDraft } from '~/utils/seating/draft'
import { removedOccupiedSeats, toEditBody } from '~/utils/seating/editLayout'
import {
  type SeatingOccupant,
  type SeatingPlanEntry,
} from '@repo/shared/src/api/general/seating/seatingPlan.schema'

type Removal = ReturnType<typeof removedOccupiedSeats>[number]
type SaveResult = 'saved' | 'confirm' | 'failed'
type SendResult = 'saved' | 'changed' | 'failed'

// The editor works on a draft of the plan and stores it as a whole. `saved` is the plan as stored, against which the
// draft is compared and the seats it removes are found.
export default function useSeatingEditor(planId: number) {
  const $seatingPlans = useSeatingPlans()

  const saved = ref<SeatingPlanEntry | null>(null)
  const draft = ref<DraftPlan | null>(null)
  const selectedKeys = ref<string[]>([])
  // the occupants a save would unseat, which the admin is asked about
  const pendingRemovals = ref<Removal[]>([])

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
    const plan = await $seatingPlans.apiGet(planId)
    saved.value = plan
    draft.value = plan ? toDraft(plan) : null
    selectedKeys.value = []
    pendingRemovals.value = []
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

    saved.value = {
      ...saved.value,
      elements: saved.value.elements.map((element) => ({
        ...element,
        seats: element.seats.map((seat) => ({
          ...seat,
          occupant: occupantOf(seat.id),
        })),
      })),
    }
    draft.value = {
      ...draft.value,
      elements: draft.value.elements.map((element) => ({
        ...element,
        seats: element.seats.map((seat) => ({
          ...seat,
          occupant: occupantOf(seat.id),
        })),
      })),
    }
  }

  // a change that removes elements takes them out of the selection
  const apply = (change: (plan: DraftPlan) => DraftPlan) => {
    if (!draft.value) {
      return
    }
    const plan = change(draft.value)
    draft.value = plan
    selectedKeys.value = selectedKeys.value.filter((key) =>
      plan.elements.some((element) => element.key === key),
    )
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

  // The save carries the version the editor loaded. When another save came in since, the draft was built on a layout
  // that is gone, so the editor loads the stored plan and the toast asks to apply the changes again.
  const send = async (confirmedRemovals: Removal[]): Promise<SendResult> => {
    let isChanged = false
    const response = await $seatingPlans.apiEdit(
      planId,
      {
        ...toEditBody(
          draft.value!,
          confirmedRemovals.map(({ seatId, userId }) => ({ seatId, userId })),
        ),
        version: saved.value!.version,
      },
      (code) => {
        isChanged = code === 'seatingPlanChanged'
        return false
      },
    )
    if (isChanged) {
      await load()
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
    const removals = saved.value
      ? removedOccupiedSeats(saved.value, draft.value)
      : []
    pendingRemovals.value = removals
    // nobody left to ask about: a plain save goes through now
    return removals.length && pairsOf(removals) !== pairsOf(confirmed)
      ? 'confirm'
      : 'failed'
  }

  const cancel = () => {
    draft.value = saved.value ? toDraft(saved.value) : null
    selectedKeys.value = []
    pendingRemovals.value = []
  }

  return {
    saved,
    draft,
    selectedKeys,
    isDirty,
    load,
    refreshOccupants,
    apply,
    select,
    pendingRemovals,
    save,
    confirmAndSave,
    cancel,
  }
}
