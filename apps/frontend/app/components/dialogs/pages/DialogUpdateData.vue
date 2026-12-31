<template>
  <!-- the import runs on in the backend, so a click beside the dialog doesn't close it and lose the result -->
  <VDialog v-model="isOpen" max-width="600px" :persistent="isLoading">
    <VCard>
      <VCardTitle>
        {{ $i18n.t('pages.gamesAdmin.updateData.title') }}
      </VCardTitle>

      <VCardText>
        <div v-if="!isLoading && !result">
          {{ $i18n.t('pages.gamesAdmin.updateData.description') }}
        </div>

        <div v-if="isLoading" class="text-center py-4">
          <VProgressCircular indeterminate color="primary" />
          <div class="mt-2">
            {{ $i18n.t('pages.gamesAdmin.updateData.loading') }}
          </div>
        </div>

        <div v-if="result">
          <VAlert
            :type="result.errors.length > 0 ? 'warning' : 'success'"
            class="mb-4"
          >
            {{ $i18n.t('pages.gamesAdmin.updateData.completed') }}
          </VAlert>

          <div class="mb-4">
            <div>
              <strong>
                {{ $i18n.t('pages.gamesAdmin.updateData.imported') }}:
              </strong>
              {{ result.imported }}
            </div>
            <div>
              <strong>
                {{ $i18n.t('pages.gamesAdmin.updateData.skipped') }}:
              </strong>
              {{ result.skipped }}
            </div>
          </div>

          <div class="mb-4">
            <div>
              <strong>
                {{ $i18n.t('pages.gamesAdmin.updateData.gamedigEntries') }}:
              </strong>
              {{ result.summary.gamedigEntries }}
            </div>
            <div>
              <strong>
                {{ $i18n.t('pages.gamesAdmin.updateData.etiEntries') }}:
              </strong>
              {{ result.summary.etiEntries }}
            </div>
            <div>
              <strong>
                {{ $i18n.t('pages.gamesAdmin.updateData.mergedEntries') }}:
              </strong>
              {{ result.summary.mergedEntries }}
            </div>
          </div>

          <div v-if="result.errors.length > 0">
            <VAlert type="error" class="mb-2">
              {{ $i18n.t('pages.gamesAdmin.updateData.errors') }}
            </VAlert>
            <ul>
              <li v-for="error in result.errors" :key="error">{{ error }}</li>
            </ul>
          </div>
        </div>
      </VCardText>

      <VCardActions>
        <VSpacer />
        <VBtn
          v-if="!result"
          variant="outlined"
          :disabled="isLoading"
          @click="close"
        >
          {{ $i18n.t('form.cancel') }}
        </VBtn>
        <VBtn
          v-if="!result"
          color="primary"
          :loading="isLoading"
          @click="onUpdateData"
        >
          {{ $i18n.t('pages.gamesAdmin.updateData.start') }}
        </VBtn>
        <VBtn v-if="result" color="primary" @click="close">
          {{ $i18n.t('form.close') }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<script lang="ts" setup>
import useGames from '~/composables/admin/useGames'
import type { UpdateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'

const isOpen = defineModel<boolean>()
const emit = defineEmits(['success'])

const $games = useGames()
const $i18n = useI18n()

const isLoading = ref(false)
const result = ref<UpdateGamesDataResponseSchema | null>(null)

const close = () => {
  isOpen.value = false
}

// The result is cleared when the dialog opens instead of when it closes, so it stays during the closing animation and
// a close by Escape or beside the dialog doesn't bring the old result back next time
watch(isOpen, (isNowOpen) => {
  if (isNowOpen && !isLoading.value) {
    result.value = null
  }
})

const onUpdateData = async () => {
  isLoading.value = true

  try {
    const response = await $games.apiUpdateData()
    if (response) {
      result.value = response
      emit('success')
    }
  } finally {
    isLoading.value = false
  }
}
</script>
