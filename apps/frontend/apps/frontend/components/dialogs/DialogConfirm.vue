<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t('dialog.confirm.header')"
    :btn-primary-text="$t('form.delete')"
    @save="onSave"
  >
    <template #default>
      <VRow>
        <VCol>
          <VLabel>
            {{ $t('dialog.confirm.text') }}
          </VLabel>
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'

interface Props {
  data: any
  modelValue: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'confirm'])
const isDialogOpen = useModelWrapper<boolean>(props)

const dialogClose = () => {
  isDialogOpen.value = false
}

const onSave = async () => {
  $emit('confirm', props.data)
  dialogClose()
}
</script>
