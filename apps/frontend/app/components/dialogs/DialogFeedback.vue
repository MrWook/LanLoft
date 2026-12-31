<template>
  <DialogWrapper
    v-model="dialog"
    :title="$t('feedback.title')"
    :btn-primary-text="$t('form.submit')"
    :is-primary-disabled="!canSend"
    :is-loading="isSaving"
    @save="save"
  >
    <template #activator="props">
      <!-- only the icon on phones, where the text pushed the app bar wider than the screen -->
      <VBtn v-bind="props">
        <span class="feedback-text mr-3" data-testid="feedback-button-text">
          {{ $t('feedback.feedback') }}
        </span>
        <VIcon :icon="mdiComment" />
      </VBtn>
    </template>
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.username"
            name="username"
            :label="$t('feedback.username')"
            :maxlength="FEEDBACK_USERNAME_MAX_LENGTH"
          />
        </VCol>
        <VCol cols="12">
          <div class="text-subtitle-2 mb-1">
            {{ $t('feedback.ratingsHint') }}
          </div>
          <!-- a second tap on the chosen star takes the rating back -->
          <div
            v-for="scale in FEEDBACK_SCALES"
            :key="scale"
            role="group"
            :aria-label="$t(`feedback.scales.${scale}`)"
            class="feedback-scale"
          >
            <span class="feedback-scale__label">
              {{ $t(`feedback.scales.${scale}`) }}
            </span>
            <VRating
              v-model="model.ratings[scale]"
              clearable
              hover
              density="comfortable"
              color="amber"
            />
          </div>
        </VCol>
        <VCol cols="12">
          <FormTextArea
            v-model="model.feedback"
            name="feedback"
            :label="$t('feedback.feedback')"
            :maxlength="FEEDBACK_MAX_LENGTH"
          />
        </VCol>
      </VRow>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import { mdiComment } from '@mdi/js'
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import FormTextArea from '~/components/common/form/FormTextArea.vue'
import {
  FEEDBACK_MAX_LENGTH,
  FEEDBACK_SCALES,
  type FeedbackScale,
  FEEDBACK_USERNAME_MAX_LENGTH,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'

const dialog = ref(false)
const dialogClose = () => {
  dialog.value = false
}

// 0 is a scale nobody rated, which is what VRating's clear sets
const emptyRatings = () => ({
  food: 0,
  network: 0,
  organisation: 0,
  overall: 0,
})

const model = ref({
  username: '',
  feedback: '',
  ratings: emptyRatings(),
})

const resetForm = () => {
  model.value = {
    username: '',
    feedback: '',
    ratings: emptyRatings(),
  }
}

const hasText = computed(() => model.value.feedback.trim() !== '')
const hasRating = computed(() =>
  FEEDBACK_SCALES.some((scale) => model.value.ratings[scale] > 0),
)
// A text or a rating is needed, and the server refuses an empty one
const canSend = computed(() => hasText.value || hasRating.value)

// The name is only a hint for the orga, so a logged-in user gets theirs filled in and may still change it
const { user } = useUser()
watch(dialog, (isOpen) => {
  if (isOpen && !model.value.username && user.value.username) {
    model.value.username = user.value.username
  }
})

// A second click while the request runs would store the feedback twice, as the server doesn't dedupe it
const isSaving = ref(false)

const save = async () => {
  if (isSaving.value) {
    return
  }
  // only what was filled in goes out: the text when it is not blank and the scales that got stars
  const ratings: Partial<Record<FeedbackScale, number>> = {}
  for (const scale of FEEDBACK_SCALES) {
    if (model.value.ratings[scale] > 0) {
      ratings[scale] = model.value.ratings[scale]
    }
  }
  const body = {
    username: model.value.username,
    ...(hasText.value ? { feedback: model.value.feedback } : {}),
    ...(Object.keys(ratings).length ? { ratings } : {}),
  }

  isSaving.value = true
  try {
    // thanks for the feedback instead of the generic "adding was successful"
    const result = await useApiCall(
      '/admin/feedback',
      {
        method: 'post',
        body,
      },
      'feedback',
    )

    if (result) {
      resetForm()
      dialogClose()
    }
  } finally {
    isSaving.value = false
  }
}
</script>

<style lang="scss" scoped>
.feedback-scale {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0 12px;
}

.feedback-scale__label {
  flex: 0 0 8em;
}

// below the sm breakpoint of Vuetify the text is only read out, it stays the name of the button
@media (max-width: 599.98px) {
  .feedback-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
</style>
