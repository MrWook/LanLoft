<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.restaurants.saveDialog.header')"
    :on-save="save"
  >
    <template #default>
      <p class="text-medium-emphasis mb-4">
        {{ $t('pages.restaurants.saveDialog.hint') }}
      </p>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.restaurants.name')"
            :counter="RESTAURANT_NAME_MAX_LENGTH"
            :maxlength="RESTAURANT_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
            :error-messages="nameError"
            data-testid="restaurant-save-name"
            @update:model-value="nameError = ''"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.phone"
            name="phone"
            type="tel"
            :label="$t('pages.restaurants.phone')"
            :counter="RESTAURANT_PHONE_MAX_LENGTH"
            :maxlength="RESTAURANT_PHONE_MAX_LENGTH"
            data-testid="restaurant-save-phone"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFoodRunMenuRules from '~/composables/pages/general/useFoodRunMenuRules'
import useRestaurants from '~/composables/pages/general/useRestaurants'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import {
  RESTAURANT_NAME_MAX_LENGTH,
  RESTAURANT_PHONE_MAX_LENGTH,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'

const { ruleRequireText } = useFoodRunMenuRules()

interface Props {
  modelValue: boolean
  runId: number
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $restaurants = useRestaurants()

const model = ref({ name: '', phone: '' })
const nameError = ref('')

watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = { name: '', phone: '' }
    nameError.value = ''
  }
})

// The name belongs to the field, so a taken one shows there and the dialog stays open for another name.
const showTakenName = (code: unknown) => {
  if (code !== 'restaurantNameTaken') {
    return false
  }
  nameError.value = $i18n.t('fetch.errors.restaurantNameTaken')
  return true
}

const save = async () => {
  const phone = model.value.phone.trim()
  const isSaved = await $restaurants.saveFromRun(
    props.runId,
    { name: model.value.name.trim(), phone: phone === '' ? null : phone },
    showTakenName,
  )
  if (isSaved) {
    $emit('save')
    isDialogOpen.value = false
  }
}
</script>
