<template>
  <VCard
    class="seating-editor-tools"
    variant="flat"
    data-testid="seating-editor-tools"
  >
    <VCardText>
      <section class="seating-editor-tools__section">
        <h2 class="text-subtitle-1 mb-2">
          {{ $t('pages.seatingEditor.tools.hall') }}
        </h2>
        <VTextField
          v-model="hallWidth"
          name="hallWidth"
          type="number"
          step="0.1"
          suffix="m"
          density="compact"
          :label="$t('pages.seatingEditor.tools.hallWidth')"
          :rules="[(value: string) => ruleHall(value, 'widthCm')]"
          @update:model-value="resizeHallTo"
        />
        <VTextField
          v-model="hallDepth"
          name="hallDepth"
          type="number"
          step="0.1"
          suffix="m"
          density="compact"
          :label="$t('pages.seatingEditor.tools.hallDepth')"
          :rules="[(value: string) => ruleHall(value, 'depthCm')]"
          @update:model-value="resizeHallTo"
        />
      </section>

      <section class="seating-editor-tools__section">
        <h2 class="text-subtitle-1 mb-2">
          {{ $t('pages.seatingEditor.tools.table') }}
        </h2>
        <div class="d-flex ga-2">
          <VTextField
            v-model="tableWidth"
            name="tableWidth"
            type="number"
            suffix="cm"
            density="compact"
            :label="$t('pages.seatingEditor.tools.tableWidth')"
            :rules="[(value: string) => ruleTableSize(value, 'widthCm')]"
          />
          <VTextField
            v-model="tableDepth"
            name="tableDepth"
            type="number"
            suffix="cm"
            density="compact"
            :label="$t('pages.seatingEditor.tools.tableDepth')"
            :rules="[(value: string) => ruleTableSize(value, 'depthCm')]"
          />
        </div>
        <!-- the sizes of the tables already in the plan -->
        <div v-if="presets.length" class="d-flex flex-wrap ga-1 mb-3">
          <VChip
            v-for="preset in presets"
            :key="`${preset.widthCm}x${preset.depthCm}`"
            size="small"
            data-testid="table-size-preset"
            @click="usePreset(preset)"
          >
            {{ preset.widthCm }} × {{ preset.depthCm }}
          </VChip>
        </div>
        <VBtn
          block
          color="primary"
          variant="tonal"
          :prepend-icon="mdiTablePlus"
          :disabled="!tableSize"
          @click="addTable"
        >
          {{ $t('pages.seatingEditor.tools.addTable') }}
        </VBtn>
      </section>

      <section class="seating-editor-tools__section">
        <h2 class="text-subtitle-1 mb-2">
          {{ $t('pages.seatingEditor.tools.more') }}
        </h2>
        <div class="d-flex flex-column ga-2">
          <VBtn
            block
            variant="tonal"
            :prepend-icon="mdiSquareOutline"
            @click="addArea"
          >
            {{ $t('pages.seatingEditor.tools.addArea') }}
          </VBtn>
          <VBtn block variant="tonal" :prepend-icon="mdiWall" @click="addWall">
            {{ $t('pages.seatingEditor.tools.addWall') }}
          </VBtn>
        </div>
      </section>
    </VCardText>
  </VCard>
</template>

<script lang="ts" setup>
import { mdiSquareOutline, mdiTablePlus, mdiWall } from '@mdi/js'
import {
  SEATING_ELEMENT_MIN_CM,
  SEATING_HALL_MAX_CM,
  SEATING_HALL_MIN_CM,
  SeatingElementKind,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { DraftPlan } from '~/utils/seating/draft'
import {
  addElement,
  resizeHall,
  tableSizePresets,
} from '~/utils/seating/editLayout'
import {
  parseWholeNumber,
  parseMeters,
  toCentimeters,
} from '~/utils/seating/units'

interface Props {
  plan: DraftPlan
}

type Axis = 'widthCm' | 'depthCm'

const props = defineProps<Props>()
const $emit = defineEmits<{
  // the changed plan, what to select in it, and the key that makes changes in a row one step of the undo
  change: [plan: DraftPlan, selectedKeys?: string[], mergeKey?: string]
}>()
const $i18n = useI18n()

// new areas and walls, made smaller in a smaller hall
const AREA_SIZE = { widthCm: 300, depthCm: 200 }
const WALL_SIZE = { widthCm: 300, depthCm: 20 }

// The hall as typed, which changes the plan only when the elements fit in it
const hallWidth = ref('')
const hallDepth = ref('')
const metersOf = (centimeters: number) => String(centimeters / 100)
watch(
  () => [props.plan.widthCm, props.plan.depthCm],
  ([widthCm, depthCm]) => {
    if (parseMeters(hallWidth.value) !== widthCm / 100) {
      hallWidth.value = metersOf(widthCm)
    }
    if (parseMeters(hallDepth.value) !== depthCm / 100) {
      hallDepth.value = metersOf(depthCm)
    }
  },
  { immediate: true },
)

const hallLimits = {
  min: SEATING_HALL_MIN_CM / 100,
  max: SEATING_HALL_MAX_CM / 100,
}
const hallSizeOf = (value: string) => {
  const meters = parseMeters(value)
  return meters !== null && meters >= hallLimits.min && meters <= hallLimits.max
    ? toCentimeters(meters)
    : null
}
const typedHall = () => {
  const widthCm = hallSizeOf(hallWidth.value)
  const depthCm = hallSizeOf(hallDepth.value)
  return widthCm === null || depthCm === null ? null : { widthCm, depthCm }
}

const ruleHall = (value: string, axis: Axis) => {
  if (value.trim() === '') {
    return $i18n.t('form.validation.required')
  }
  if (parseMeters(value) === null) {
    return $i18n.t('pages.seatingAdmin.dialog.sizeDecimals')
  }
  const centimeters = hallSizeOf(value)
  if (centimeters === null) {
    return $i18n.t('pages.seatingAdmin.dialog.sizeRange', hallLimits)
  }
  return resizeHall(props.plan, {
    widthCm: props.plan.widthCm,
    depthCm: props.plan.depthCm,
    [axis]: centimeters,
  })
    ? true
    : $i18n.t('pages.seatingEditor.tools.hallTooSmall')
}

const resizeHallTo = () => {
  const size = typedHall()
  if (
    !size ||
    (size.widthCm === props.plan.widthCm && size.depthCm === props.plan.depthCm)
  ) {
    return
  }
  const resized = resizeHall(props.plan, size)
  if (resized) {
    $emit('change', resized, undefined, 'hall')
  }
}

// The size of the next table
const tableWidth = ref('180')
const tableDepth = ref('80')
const presets = computed(() => tableSizePresets(props.plan))

const tableSizeOf = (value: string, axis: Axis) => {
  const centimeters = parseWholeNumber(value)
  return centimeters !== null &&
    centimeters >= SEATING_ELEMENT_MIN_CM &&
    centimeters <= props.plan[axis]
    ? centimeters
    : null
}
const ruleTableSize = (value: string, axis: Axis) =>
  tableSizeOf(value, axis) === null
    ? $i18n.t('pages.seatingEditor.tools.sizeRange', {
        min: SEATING_ELEMENT_MIN_CM,
        max: props.plan[axis],
      })
    : true
const tableSize = computed(() => {
  const widthCm = tableSizeOf(tableWidth.value, 'widthCm')
  const depthCm = tableSizeOf(tableDepth.value, 'depthCm')
  return widthCm === null || depthCm === null ? null : { widthCm, depthCm }
})

const usePreset = (preset: { widthCm: number; depthCm: number }) => {
  tableWidth.value = String(preset.widthCm)
  tableDepth.value = String(preset.depthCm)
}

const add = (
  kind: SeatingElementKind,
  size: { widthCm: number; depthCm: number },
  label = '',
) => {
  const added = addElement(
    props.plan,
    kind,
    {
      widthCm: Math.min(size.widthCm, props.plan.widthCm),
      depthCm: Math.min(size.depthCm, props.plan.depthCm),
    },
    label,
  )
  $emit('change', added.plan, [added.key])
}

const addTable = () => {
  if (tableSize.value) {
    add(SeatingElementKind.TABLE, tableSize.value)
  }
}
const addArea = () => {
  add(
    SeatingElementKind.AREA,
    AREA_SIZE,
    $i18n.t('pages.seatingEditor.tools.newArea'),
  )
}
const addWall = () => {
  add(SeatingElementKind.WALL, WALL_SIZE)
}
</script>

<style lang="scss" scoped>
.seating-editor-tools {
  height: 100%;
  overflow-y: auto;
}

.seating-editor-tools__section + .seating-editor-tools__section {
  margin-top: 16px;
}
</style>
