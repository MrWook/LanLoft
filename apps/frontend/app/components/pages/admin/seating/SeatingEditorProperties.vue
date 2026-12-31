<template>
  <VCard
    class="seating-editor-properties"
    variant="flat"
    data-testid="seating-editor-properties"
  >
    <VCardText>
      <p
        v-if="!selection.length"
        class="text-medium-emphasis"
        data-testid="seating-editor-no-selection"
      >
        {{ $t('pages.seatingEditor.properties.noSelection') }}
      </p>

      <template v-else>
        <h2 class="text-subtitle-1 mb-2">
          {{
            element
              ? $t(`pages.seatingEditor.properties.kinds.${element.kind}`)
              : $t('pages.seatingEditor.properties.several', {
                  count: selection.length,
                })
          }}
        </h2>

        <template v-if="element">
          <VTextField
            v-if="element.kind === SeatingElementKind.AREA"
            :model-value="element.label"
            name="label"
            density="compact"
            :maxlength="SEATING_ELEMENT_LABEL_MAX_LENGTH"
            :label="$t('pages.seatingEditor.properties.label')"
            @update:model-value="onLabel"
          />
          <div class="d-flex ga-2">
            <VTextField
              v-model="sizeTexts.widthCm"
              name="width"
              type="number"
              suffix="cm"
              density="compact"
              :label="$t('pages.seatingEditor.properties.width')"
              :rules="[(value: string) => ruleSize(value, 'widthCm')]"
              @update:model-value="onSize"
            />
            <VTextField
              v-model="sizeTexts.depthCm"
              name="depth"
              type="number"
              suffix="cm"
              density="compact"
              :label="$t('pages.seatingEditor.properties.depth')"
              :rules="[(value: string) => ruleSize(value, 'depthCm')]"
              @update:model-value="onSize"
            />
          </div>
          <VBtn
            block
            variant="tonal"
            :class="canRotate ? 'mb-4' : 'mb-1'"
            :prepend-icon="mdiRotateRight"
            :disabled="!canRotate"
            @click="onRotate"
          >
            {{ $t('pages.seatingEditor.properties.rotate') }}
          </VBtn>
          <p
            v-if="!canRotate"
            class="text-caption text-medium-emphasis mb-4"
            data-testid="seating-rotate-too-big"
          >
            {{ $t('pages.seatingEditor.properties.rotateTooBig') }}
          </p>

          <template v-if="element.kind === SeatingElementKind.TABLE">
            <h3 class="text-subtitle-2 mb-2">
              {{ $t('pages.seatingEditor.properties.seats') }}
            </h3>
            <div class="seating-editor-properties__sides">
              <VTextField
                v-for="side in SIDES"
                :key="side"
                v-model="countTexts[side]"
                :name="`seats-${side}`"
                type="number"
                density="compact"
                :label="$t(`pages.seatingEditor.properties.sides.${side}`)"
                :rules="[ruleCount]"
                @update:model-value="onCount(side, $event)"
              />
            </div>

            <h3 class="text-subtitle-2 mb-2">
              {{ $t('pages.seatingEditor.properties.seatLabels') }}
            </h3>
            <div
              class="seating-editor-properties__labels"
              data-testid="seat-labels"
            >
              <VTextField
                v-for="seat in seats"
                :key="seat.key"
                :model-value="seat.label"
                :name="`seat-${seat.key}`"
                density="compact"
                :maxlength="SEATING_SEAT_LABEL_MAX_LENGTH"
                :aria-label="$t('pages.seatingEditor.properties.seatLabel')"
                :hint="seat.occupant?.username"
                :persistent-hint="Boolean(seat.occupant)"
                :error-messages="labelErrorOf(seat)"
                @update:model-value="onRename(seat.key, $event)"
              />
            </div>
          </template>
        </template>

        <div class="d-flex ga-2 mt-2">
          <VBtn
            variant="tonal"
            :prepend-icon="mdiContentCopy"
            @click="onDuplicate"
          >
            {{ $t('pages.seatingEditor.properties.duplicate') }}
          </VBtn>
          <VBtn
            variant="tonal"
            color="error"
            :prepend-icon="mdiDeleteOutline"
            @click="onRemove"
          >
            {{ $t('pages.seatingEditor.properties.remove') }}
          </VBtn>
        </div>
      </template>
    </VCardText>
  </VCard>
</template>

<script lang="ts" setup>
import { mdiContentCopy, mdiDeleteOutline, mdiRotateRight } from '@mdi/js'
import {
  SEATING_ELEMENT_LABEL_MAX_LENGTH,
  SEATING_ELEMENT_MIN_CM,
  SEATING_MAX_SEATS_PER_SIDE,
  SEATING_SEAT_LABEL_MAX_LENGTH,
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { DraftPlan, DraftSeat } from '~/utils/seating/draft'
import {
  canRotateElement,
  duplicateElements,
  isSeatLabelTaken,
  removeElements,
  renameSeat,
  resizeElement,
  rotateElement,
  setElementLabel,
  setSeatCount,
} from '~/utils/seating/editLayout'
import { seatCountsBySide } from '~/utils/seating/geometry'
import { parseWholeNumber } from '~/utils/seating/units'

interface Props {
  plan: DraftPlan
  selectedKeys: string[]
}

type Axis = 'widthCm' | 'depthCm'

const props = defineProps<Props>()
const $emit = defineEmits<{
  // the changed plan, what to select in it, and the key that makes changes in a row one step of the undo
  change: [plan: DraftPlan, selectedKeys?: string[], mergeKey?: string]
}>()
const $i18n = useI18n()

// in the order they go round the table
const SIDES = [
  SeatingSide.TOP,
  SeatingSide.RIGHT,
  SeatingSide.BOTTOM,
  SeatingSide.LEFT,
]

const selection = computed(() =>
  props.plan.elements.filter((entry) => props.selectedKeys.includes(entry.key)),
)
// the one selected element, which has its own properties
const element = computed(() =>
  selection.value.length === 1 ? selection.value[0] : null,
)

// The size and the chair counts as typed, which change the plan once they are valid
const sizeTexts = reactive<Record<Axis, string>>({ widthCm: '', depthCm: '' })
const countTexts = reactive<Record<SeatingSide, string>>({
  [SeatingSide.TOP]: '',
  [SeatingSide.RIGHT]: '',
  [SeatingSide.BOTTOM]: '',
  [SeatingSide.LEFT]: '',
})
const counts = computed(() =>
  element.value ? seatCountsBySide(element.value.seats) : null,
)
watch(
  () => [element.value?.key, element.value?.widthCm, element.value?.depthCm],
  () => {
    for (const axis of ['widthCm', 'depthCm'] as const) {
      const size = element.value?.[axis]
      if (size !== undefined && parseWholeNumber(sizeTexts[axis]) !== size) {
        sizeTexts[axis] = String(size)
      }
    }
  },
  { immediate: true },
)
watch(
  [() => element.value?.key, counts],
  () => {
    for (const side of SIDES) {
      const count = counts.value?.[side]
      if (count !== undefined && parseWholeNumber(countTexts[side]) !== count) {
        countTexts[side] = String(count)
      }
    }
  },
  { immediate: true },
)

const sizeOf = (value: string, axis: Axis) => {
  const centimeters = parseWholeNumber(value)
  return centimeters !== null &&
    centimeters >= SEATING_ELEMENT_MIN_CM &&
    centimeters <= props.plan[axis]
    ? centimeters
    : null
}
const ruleSize = (value: string, axis: Axis) =>
  sizeOf(value, axis) === null
    ? $i18n.t('pages.seatingEditor.tools.sizeRange', {
        min: SEATING_ELEMENT_MIN_CM,
        max: props.plan[axis],
      })
    : true

const countOf = (value: string) => {
  const count = parseWholeNumber(value)
  return count !== null && count <= SEATING_MAX_SEATS_PER_SIDE ? count : null
}
const ruleCount = (value: string) =>
  countOf(value) === null
    ? $i18n.t('pages.seatingEditor.properties.countRange', {
        max: SEATING_MAX_SEATS_PER_SIDE,
      })
    : true

// on top and bottom from left to right, on the sides from top to bottom
const seats = computed(() =>
  [...(element.value?.seats ?? [])].sort(
    (first, second) =>
      SIDES.indexOf(first.side) - SIDES.indexOf(second.side) ||
      first.position - second.position,
  ),
)

// A taken or empty label stays in the draft, so the field shows what was typed, and the page refuses to save it
const labelErrorOf = (seat: DraftSeat) => {
  if (!seat.label.trim()) {
    return [$i18n.t('pages.seatingEditor.properties.labelRequired')]
  }
  return isSeatLabelTaken(props.plan, seat.label, seat.key)
    ? [$i18n.t('pages.seatingEditor.properties.labelTaken')]
    : []
}

const onLabel = (label: string) => {
  if (!element.value) {
    return
  }
  const { key } = element.value
  $emit(
    'change',
    setElementLabel(props.plan, key, label),
    undefined,
    `label:${key}`,
  )
}

const onSize = () => {
  const widthCm = sizeOf(sizeTexts.widthCm, 'widthCm')
  const depthCm = sizeOf(sizeTexts.depthCm, 'depthCm')
  const current = element.value
  if (
    !current ||
    widthCm === null ||
    depthCm === null ||
    (widthCm === current.widthCm && depthCm === current.depthCm)
  ) {
    return
  }
  $emit(
    'change',
    resizeElement(props.plan, current.key, { widthCm, depthCm }),
    undefined,
    `size:${current.key}`,
  )
}

const canRotate = computed(() =>
  element.value ? canRotateElement(props.plan, element.value.key) : false,
)
const onRotate = () => {
  if (element.value && canRotate.value) {
    $emit('change', rotateElement(props.plan, element.value.key))
  }
}

const onCount = (side: SeatingSide, value: string) => {
  const count = countOf(value)
  if (!element.value || count === null || count === counts.value?.[side]) {
    return
  }
  $emit('change', setSeatCount(props.plan, element.value.key, side, count))
}

const onRename = (seatKey: string, label: string) => {
  $emit(
    'change',
    renameSeat(props.plan, seatKey, label),
    undefined,
    `seat:${seatKey}`,
  )
}

const onDuplicate = () => {
  const duplicated = duplicateElements(props.plan, props.selectedKeys)
  $emit('change', duplicated.plan, duplicated.keys)
}

const onRemove = () => {
  $emit('change', removeElements(props.plan, props.selectedKeys), [])
}
</script>

<style lang="scss" scoped>
.seating-editor-properties {
  height: 100%;
  overflow-y: auto;
}

.seating-editor-properties__sides {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 8px;
}

.seating-editor-properties__labels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 8px;
}
</style>
