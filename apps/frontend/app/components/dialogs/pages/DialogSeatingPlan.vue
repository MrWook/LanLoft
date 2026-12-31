<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.seatingAdmin.dialog.header')"
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.seatingAdmin.dialog.name')"
            :counter="SEATING_PLAN_NAME_MAX_LENGTH"
            :maxlength="SEATING_PLAN_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.width"
            name="width"
            type="number"
            step="0.1"
            :label="$t('pages.seatingAdmin.dialog.width')"
            :rules="[ruleMeters]"
            suffix="m"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.depth"
            name="depth"
            type="number"
            step="0.1"
            :label="$t('pages.seatingAdmin.dialog.depth')"
            :rules="[ruleMeters]"
            suffix="m"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useSeatingPlans from '~/composables/pages/admin/useSeatingPlans'
import { parseMeters, toCentimeters } from '~/utils/seating/units'
import {
  SEATING_HALL_MAX_CM,
  SEATING_HALL_MIN_CM,
  SEATING_PLAN_NAME_MAX_LENGTH,
} from '@repo/shared/src/api/general/seating/seatingTypes'

interface Props {
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $seatingPlans = useSeatingPlans()
const $i18n = useI18n()

// the hall is typed in meters, the plan keeps centimeters
const createEmptyForm = () => ({ name: '', width: '', depth: '' })
const model = ref(createEmptyForm())

const sizeLimits = {
  min: SEATING_HALL_MIN_CM / 100,
  max: SEATING_HALL_MAX_CM / 100,
}

const ruleName = (value: string) => {
  return value.trim() === '' ? $i18n.t('form.validation.required') : true
}
const ruleMeters = (value: string | number) => {
  if (String(value).trim() === '') {
    return $i18n.t('form.validation.required')
  }
  const meters = parseMeters(value)
  if (meters === null) {
    return $i18n.t('pages.seatingAdmin.dialog.sizeDecimals')
  }
  return meters >= sizeLimits.min && meters <= sizeLimits.max
    ? true
    : $i18n.t('pages.seatingAdmin.dialog.sizeRange', sizeLimits)
}

const onSave = async () => {
  // the form validated both sizes, so they parse
  const width = parseMeters(model.value.width)
  const depth = parseMeters(model.value.depth)
  if (width === null || depth === null) {
    return
  }
  const response = await $seatingPlans.apiCreate({
    name: model.value.name.trim(),
    widthCm: toCentimeters(width),
    depthCm: toCentimeters(depth),
  })
  if (response) {
    $emit('save', response)
    model.value = createEmptyForm()
    isDialogOpen.value = false
  }
}
</script>
