<template>
  <!-- focusable, so the arrow keys and Delete act on the selection -->
  <div
    ref="root"
    class="seating-editor-canvas"
    tabindex="0"
    data-testid="seating-editor-canvas"
    @keydown="onKeydown"
  >
    <SeatingViewport :bounds="planBounds(plan)" @zoom="scale = $event">
      <template #default="{ viewBox }">
        <div class="seating-editor-canvas__plan" @click="onClick">
          <SeatingPlanDrawing
            :plan="plan"
            :view-box="viewBox"
            :selected-keys="selectedKeys"
            :show-names="scale >= NAME_MIN_SCALE"
            @element-pointerdown="onElementPointerdown"
            @seat-click="onSeatClick"
          />
        </div>
      </template>
    </SeatingViewport>
    <!-- a touch screen has no Shift key, so a switch makes every press add to the selection -->
    <VBtn
      class="seating-editor-canvas__multi-select"
      :prepend-icon="mdiSelectMultiple"
      size="small"
      :variant="isMultiSelect ? 'flat' : 'tonal'"
      :color="isMultiSelect ? 'primary' : undefined"
      :aria-pressed="isMultiSelect"
      data-testid="seating-editor-multi-select"
      @click="isMultiSelect = !isMultiSelect"
    >
      {{ $t('pages.seatingEditor.multiSelect') }}
    </VBtn>
  </div>
</template>

<script lang="ts" setup>
import { mdiSelectMultiple } from '@mdi/js'
import { SEATING_GRID_CM } from '@repo/shared/src/api/general/seating/seatingTypes'
import SeatingPlanDrawing from '~/components/pages/general/seating/SeatingPlanDrawing.vue'
import SeatingViewport from '~/components/pages/general/seating/SeatingViewport.vue'
import type { DraftPlan } from '~/utils/seating/draft'
import { moveElements, removeElements } from '~/utils/seating/editLayout'
import { planBounds } from '~/utils/seating/geometry'

interface Props {
  plan: DraftPlan
  selectedKeys: string[]
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  select: [key: string, additive: boolean]
  clearSelection: []
  // a drag is one step of the undo, however many moves it makes
  change: [plan: DraftPlan, selectedKeys?: string[], mergeKey?: string]
}>()

// pixels per cm below which the names would be too small to read, as on the public page
const NAME_MIN_SCALE = 0.4
// pixels a pointer moves before a press on an element becomes a drag
const DRAG_THRESHOLD_PX = 3

const root = ref<HTMLElement | null>(null)
const scale = ref(1)
// while on, a press adds an element to the selection or takes it out, as Shift does
const isMultiSelect = ref(false)

// the top-left corner of the elements' block
const cornerOf = (plan: DraftPlan, keys: string[]) => {
  const elements = plan.elements.filter((element) => keys.includes(element.key))
  return {
    x: Math.min(...elements.map((element) => element.x)),
    y: Math.min(...elements.map((element) => element.y)),
  }
}

// A press on an element selects it, unless it belongs to the selection, which it then drags as a whole
let drag: {
  id: number
  pointerId: number
  keys: string[]
  pressedAt: { x: number; y: number }
  corner: { x: number; y: number }
} | null = null
let wasDragged = false
let dragCount = 0

// Every press starts afresh, also one whose drag ended without a click. Not a listener of Vue's, which would make Vue
// skip the element's behind it while the clock stands still (the visual tests), see SeatingViewport.vue.
useEventListener(
  root,
  'pointerdown',
  () => {
    wasDragged = false
  },
  { capture: true },
)

const onElementPointerdown = (key: string, event: PointerEvent) => {
  // no pan of the view
  event.stopPropagation()
  root.value?.focus({ preventScroll: true })
  if (event.shiftKey || isMultiSelect.value) {
    $emit('select', key, true)
    return
  }
  const keys = props.selectedKeys.includes(key) ? props.selectedKeys : [key]
  if (!props.selectedKeys.includes(key)) {
    $emit('select', key, false)
  }
  dragCount += 1
  drag = {
    id: dragCount,
    pointerId: event.pointerId,
    keys,
    pressedAt: { x: event.clientX, y: event.clientY },
    corner: cornerOf(props.plan, keys),
  }
}

// The block goes where the pointer took it from where it was pressed, measured on the current plan, so a refresh of
// the occupants during the drag stays
useEventListener(window, 'pointermove', (event: PointerEvent) => {
  if (drag?.pointerId !== event.pointerId) {
    return
  }
  const dx = event.clientX - drag.pressedAt.x
  const dy = event.clientY - drag.pressedAt.y
  if (!wasDragged && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
    return
  }
  wasDragged = true
  const corner = cornerOf(props.plan, drag.keys)
  $emit(
    'change',
    moveElements(
      props.plan,
      drag.keys,
      drag.corner.x + dx / scale.value - corner.x,
      drag.corner.y + dy / scale.value - corner.y,
    ),
    undefined,
    `drag:${drag.id}`,
  )
})

const endDrag = (event: PointerEvent) => {
  if (drag?.pointerId === event.pointerId) {
    drag = null
  }
}
useEventListener(window, 'pointerup', endDrag)
useEventListener(window, 'pointercancel', endDrag)

// a chair belongs to its table
const onSeatClick = (seatKey: string) => {
  const element = props.plan.elements.find((entry) =>
    entry.seats.some((seat) => seat.key === seatKey),
  )
  if (element) {
    $emit('select', element.key, isMultiSelect.value)
  }
}

// a click into the hall clears the selection, but not the end of a drag; a pan of the view clicks nothing
const onClick = (event: MouseEvent) => {
  if (wasDragged) {
    wasDragged = false
    return
  }
  const target = event.target as Element | null
  if (!target?.closest('.element, .seat')) {
    $emit('clearSelection')
  }
}

const nudges: Partial<Record<string, { dx: number; dy: number }>> = {
  ArrowLeft: { dx: -SEATING_GRID_CM, dy: 0 },
  ArrowRight: { dx: SEATING_GRID_CM, dy: 0 },
  ArrowUp: { dx: 0, dy: -SEATING_GRID_CM },
  ArrowDown: { dx: 0, dy: SEATING_GRID_CM },
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    $emit('clearSelection')
    return
  }
  if (!props.selectedKeys.length) {
    return
  }
  const nudge = nudges[event.key]
  if (nudge) {
    // no scrolling of the page
    event.preventDefault()
    $emit(
      'change',
      moveElements(props.plan, props.selectedKeys, nudge.dx, nudge.dy),
    )
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    $emit('change', removeElements(props.plan, props.selectedKeys))
  }
}
</script>

<style lang="scss" scoped>
.seating-editor-canvas {
  position: relative;
  height: 100%;
  outline: none;

  &:focus-visible {
    box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary));
  }
}

.seating-editor-canvas__plan {
  height: 100%;
}

.seating-editor-canvas__multi-select {
  position: absolute;
  top: 8px;
  left: 8px;
}

.seating-editor-canvas :deep(.element) {
  cursor: move;
}
</style>
