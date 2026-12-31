<template>
  <div class="seating-viewport">
    <div
      ref="area"
      class="seating-viewport__area"
      :class="{ 'seating-viewport__area--dragging': isDragging }"
      data-testid="seating-viewport"
      @pointerdown="onPointerdown"
      @pointermove="onPointermove"
      @pointerup="onPointerup"
      @pointercancel="onPointerup"
    >
      <slot :view-box="viewBox" />
    </div>
    <div class="seating-viewport__controls">
      <VBtn
        :icon="mdiPlus"
        size="small"
        variant="tonal"
        :aria-label="$t('pages.seating.zoomIn')"
        @click="zoomAt(ZOOM_STEP, center)"
      />
      <VBtn
        :icon="mdiMinus"
        size="small"
        variant="tonal"
        :aria-label="$t('pages.seating.zoomOut')"
        @click="zoomAt(1 / ZOOM_STEP, center)"
      />
      <VBtn
        :icon="mdiFitToScreenOutline"
        size="small"
        variant="tonal"
        :aria-label="$t('pages.seating.fit')"
        @click="fit"
      />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { mdiFitToScreenOutline, mdiMinus, mdiPlus } from '@mdi/js'
import type { Bounds } from '~/utils/seating/geometry'

interface Props {
  // what there is to see, in cm
  bounds: Bounds
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  // pixels per cm, so the page can hide what would be too small to read
  zoom: [scale: number]
}>()

const ZOOM_STEP = 1.5
// the narrowest part of the hall to zoom in on, and the one a found person is shown in
const MIN_VIEW_CM = 200
const FOCUS_VIEW_CM = 500
// pixels a pointer moves before a press becomes a drag, so a tap on a chair stays a tap
const DRAG_THRESHOLD_PX = 5

const area = ref<HTMLElement | null>(null)
const { width: areaWidth, height: areaHeight } = useElementSize(area)

// The shown part of the plan: its center and its width in cm, its height follows the area's aspect ratio
const center = ref({ x: 0, y: 0 })
const viewWidth = ref(1)

const aspectRatio = computed(() =>
  areaWidth.value > 0 && areaHeight.value > 0
    ? areaHeight.value / areaWidth.value
    : props.bounds.height / props.bounds.width,
)
const viewHeight = computed(() => viewWidth.value * aspectRatio.value)
const scale = computed(() =>
  areaWidth.value > 0 ? areaWidth.value / viewWidth.value : 1,
)
const viewBox = computed(
  () =>
    `${center.value.x - viewWidth.value / 2} ${center.value.y - viewHeight.value / 2} ${viewWidth.value} ${viewHeight.value}`,
)
watch(
  scale,
  (value) => {
    $emit('zoom', value)
  },
  { immediate: true },
)

// The width that shows all of the plan, and the widest a viewer may zoom out to
const fitWidth = computed(() =>
  Math.max(props.bounds.width, props.bounds.height / aspectRatio.value),
)
const clampWidth = (width: number) =>
  Math.min(Math.max(width, MIN_VIEW_CM), fitWidth.value * 1.2)
// the center stays on the plan, so it can't be dragged out of sight
const clampCenter = (point: { x: number; y: number }) => ({
  x: Math.min(
    Math.max(point.x, props.bounds.x),
    props.bounds.x + props.bounds.width,
  ),
  y: Math.min(
    Math.max(point.y, props.bounds.y),
    props.bounds.y + props.bounds.height,
  ),
})

const fit = () => {
  center.value = {
    x: props.bounds.x + props.bounds.width / 2,
    y: props.bounds.y + props.bounds.height / 2,
  }
  viewWidth.value = fitWidth.value
}

// Shows the whole plan until the viewer moves it, also once the area has its size
const hasMoved = ref(false)
watch(
  fitWidth,
  () => {
    if (!hasMoved.value) {
      fit()
    }
  },
  { immediate: true },
)

// Zooms keeping the point (in cm) where it is on the screen
const zoomAt = (factor: number, point: { x: number; y: number }) => {
  hasMoved.value = true
  const width = clampWidth(viewWidth.value / factor)
  const ratio = width / viewWidth.value
  center.value = clampCenter({
    x: point.x + (center.value.x - point.x) * ratio,
    y: point.y + (center.value.y - point.y) * ratio,
  })
  viewWidth.value = width
}

// Centers a point (in cm) and zooms in far enough to read the names around it
const focus = (point: { x: number; y: number }) => {
  hasMoved.value = true
  viewWidth.value = clampWidth(Math.min(viewWidth.value, FOCUS_VIEW_CM))
  center.value = clampCenter(point)
}

const toPlan = (clientX: number, clientY: number) => {
  const rect = area.value?.getBoundingClientRect()
  return {
    x:
      center.value.x -
      viewWidth.value / 2 +
      (clientX - (rect?.left ?? 0)) / scale.value,
    y:
      center.value.y -
      viewHeight.value / 2 +
      (clientY - (rect?.top ?? 0)) / scale.value,
  }
}

useEventListener(
  area,
  'wheel',
  (event: WheelEvent) => {
    event.preventDefault()
    zoomAt(
      Math.exp(-event.deltaY * 0.002),
      toPlan(event.clientX, event.clientY),
    )
  },
  { passive: false },
)

// One pointer pans, two pinch
const pointers = new Map<number, { x: number; y: number }>()
const isDragging = ref(false)
let pressedAt = { x: 0, y: 0 }
let wasDragged = false

const onPointerdown = (event: PointerEvent) => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (pointers.size === 1) {
    pressedAt = { x: event.clientX, y: event.clientY }
    wasDragged = false
  }
}

const onPointermove = (event: PointerEvent) => {
  const previous = pointers.get(event.pointerId)
  if (!previous) {
    return
  }
  const current = { x: event.clientX, y: event.clientY }

  if (pointers.size === 1) {
    if (
      !isDragging.value &&
      Math.hypot(current.x - pressedAt.x, current.y - pressedAt.y) <
        DRAG_THRESHOLD_PX
    ) {
      return
    }
    if (!isDragging.value) {
      // captured only now: a capture from the start would take the click from the chair
      area.value?.setPointerCapture(event.pointerId)
      isDragging.value = true
      wasDragged = true
    }
    hasMoved.value = true
    center.value = clampCenter({
      x: center.value.x - (current.x - previous.x) / scale.value,
      y: center.value.y - (current.y - previous.y) / scale.value,
    })
  } else if (pointers.size === 2) {
    const [other] = [...pointers.entries()]
      .filter(([id]) => id !== event.pointerId)
      .map(([, point]) => point)
    const before = Math.hypot(previous.x - other.x, previous.y - other.y)
    const after = Math.hypot(current.x - other.x, current.y - other.y)
    if (before > 0) {
      wasDragged = true
      zoomAt(
        after / before,
        toPlan((current.x + other.x) / 2, (current.y + other.y) / 2),
      )
    }
  }
  pointers.set(event.pointerId, current)
}

const onPointerup = (event: PointerEvent) => {
  pointers.delete(event.pointerId)
  if (pointers.size === 0) {
    isDragging.value = false
  }
}

// A drag that ends on a chair is no tap on it. Not a listener of Vue's: Vue skips a handler attached no earlier than
// the event, which with a stopped clock (the visual tests) would be the chair's behind this one.
useEventListener(
  area,
  'click',
  (event: MouseEvent) => {
    if (wasDragged) {
      event.stopPropagation()
      wasDragged = false
    }
  },
  { capture: true },
)

defineExpose({ focus, fit })
</script>

<style lang="scss" scoped>
.seating-viewport {
  position: relative;
  height: 100%;
}

.seating-viewport__area {
  height: 100%;
  overflow: hidden;
  touch-action: none;
  cursor: grab;
}

.seating-viewport__area--dragging {
  cursor: grabbing;
}

.seating-viewport__controls {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
