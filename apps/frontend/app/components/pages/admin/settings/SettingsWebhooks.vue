<template>
  <LayoutWidget
    :title="$t('pages.settings.webhooks.header')"
    data-testid="settings-webhooks"
  >
    <template #widget-header-action>
      <VBtn
        v-if="$webhooks.isAllowedToEdit.value"
        :prepend-icon="mdiPlus"
        variant="tonal"
        @click="onAdd"
      >
        {{ $t('pages.settings.webhooks.add') }}
      </VBtn>
    </template>
    <template #widget-content>
      <p class="text-body-2 text-medium-emphasis">
        {{ $t('pages.settings.webhooks.intro') }}
      </p>
      <VSkeletonLoader
        v-if="state.status === 'loading'"
        type="list-item-two-line"
        data-testid="webhooks-loading"
      />
      <div
        v-else-if="state.status === 'error'"
        class="d-flex align-center flex-wrap ga-2 mt-2"
        data-testid="webhooks-failed"
      >
        <span>{{ $t('pages.settings.webhooks.loadFailed') }}</span>
        <VBtn variant="tonal" @click="load">
          {{ $t('fetch.retry') }}
        </VBtn>
      </div>
      <p
        v-else-if="state.webhooks.length === 0"
        class="text-body-2 mt-2"
        data-testid="webhooks-empty"
      >
        {{ $t('pages.settings.webhooks.empty') }}
      </p>
      <VList v-else class="mt-2">
        <template v-for="webhook in state.webhooks" :key="webhook.id">
          <VListItem :data-testid="`webhook-${webhook.id}`" lines="two">
            <VListItemTitle class="d-flex align-center flex-wrap ga-2">
              <span class="webhook-name">{{ webhook.name }}</span>
              <VChip size="x-small" label>
                {{ $t(`pages.settings.webhooks.formats.${webhook.format}`) }}
              </VChip>
              <VChip v-if="!webhook.isActive" size="x-small" label>
                {{ $t('pages.settings.webhooks.inactive') }}
              </VChip>
            </VListItemTitle>
            <VListItemSubtitle class="webhook-url">
              {{ webhook.urlHint }}
            </VListItemSubtitle>
            <div class="d-flex align-center flex-wrap ga-1 mt-1">
              <VChip
                v-for="kind in webhook.events"
                :key="kind"
                size="x-small"
                variant="outlined"
              >
                {{ $t(`pages.settings.webhooks.events.${kind}`) }}
              </VChip>
              <VBtn
                v-if="webhook.failedCount > 0"
                size="small"
                variant="text"
                color="error"
                :prepend-icon="mdiAlertCircleOutline"
                :aria-expanded="openFailed?.id === webhook.id"
                :data-testid="`webhook-failed-${webhook.id}`"
                @click="toggleFailed(webhook)"
              >
                <span>{{ webhook.failedCount }}</span>
                &nbsp;{{ $t('pages.settings.webhooks.failed') }}
              </VBtn>
            </div>
            <template v-if="$webhooks.isAllowedToEdit.value" #append>
              <div class="d-flex ga-1">
                <VBtn
                  :icon="mdiSendOutline"
                  :aria-label="$t('pages.settings.webhooks.test')"
                  :title="$t('pages.settings.webhooks.test')"
                  :loading="testing.has(webhook.id)"
                  density="compact"
                  variant="plain"
                  :data-testid="`webhook-test-${webhook.id}`"
                  @click="onTest(webhook)"
                />
                <ButtonEdit
                  :label="webhook.name"
                  @click.stop="onEdit(webhook)"
                />
                <ButtonDelete
                  :label="webhook.name"
                  @click.stop="onDelete(webhook)"
                />
              </div>
            </template>
          </VListItem>
          <VAlert
            v-if="testResults.has(webhook.id)"
            :type="testAlert(webhook.id).type"
            variant="tonal"
            density="compact"
            class="mx-4 mb-2"
            closable
            :data-testid="`webhook-test-result-${webhook.id}`"
            @click:close="testResults.delete(webhook.id)"
          >
            {{ $t(testAlert(webhook.id).message) }}
            {{ testAlert(webhook.id).detail }}
          </VAlert>
          <div
            v-if="openFailed?.id === webhook.id"
            class="mx-4 mb-2"
            :data-testid="`webhook-failed-list-${webhook.id}`"
          >
            <p class="text-body-2 text-medium-emphasis">
              {{ $t('pages.settings.webhooks.failedIntro') }}
            </p>
            <VList density="compact">
              <VListItem
                v-for="delivery in openFailed.deliveries"
                :key="delivery.id"
              >
                <VListItemTitle>
                  {{ $t(`pages.settings.webhooks.events.${delivery.event}`) }}
                  ·
                  {{ $d(new Date(delivery.createdAt), 'dateDayTime') }}
                </VListItemTitle>
                <VListItemSubtitle class="webhook-error">
                  {{ delivery.lastError }}
                </VListItemSubtitle>
              </VListItem>
            </VList>
            <VBtn
              v-if="$webhooks.isAllowedToEdit.value"
              variant="tonal"
              size="small"
              :prepend-icon="mdiBroom"
              @click="onClearFailed(webhook)"
            >
              {{ $t('pages.settings.webhooks.clearFailed') }}
            </VBtn>
          </div>
        </template>
      </VList>
      <DialogWebhook v-model="isDialogOpen" :data="dialogData" @saved="load" />
      <DialogConfirm
        v-model="isConfirmDialogOpen"
        :data="confirmDialogData"
        :item-name="confirmDialogData?.name"
        @confirm="onConfirmRemove"
      />
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import {
  mdiAlertCircleOutline,
  mdiBroom,
  mdiPlus,
  mdiSendOutline,
} from '@mdi/js'
import type {
  FailedWebhookDelivery,
  TestWebhookResponse,
  WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import ButtonEdit from '~/components/common/buttons/ButtonEdit.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogWebhook from '~/components/dialogs/pages/DialogWebhook.vue'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import useWebhooks from '~/composables/admin/useWebhooks'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'

type WebhooksState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; webhooks: WebhookItem[] }

const $webhooks = useWebhooks()

// The webhooks publish no live update: only the admins change them, here, and the failed count of a delivery that
// gives up meanwhile shows on the next visit.
const state = shallowRef<WebhooksState>({ status: 'loading' })
const load = async () => {
  const webhooks = await $webhooks.apiList()
  if (webhooks) {
    state.value = { status: 'ok', webhooks }
    return
  }
  // a failed reload keeps the list shown
  if (state.value.status !== 'ok') {
    state.value = { status: 'error' }
  }
}
void load()

const isDialogOpen = ref(false)
// null adds a webhook
const dialogData = ref<WebhookItem | null>(null)
const onAdd = () => {
  dialogData.value = null
  isDialogOpen.value = true
}
const onEdit = (webhook: WebhookItem) => {
  dialogData.value = webhook
  isDialogOpen.value = true
}

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<WebhookItem>()
const onConfirmRemove = async (webhook: WebhookItem) => {
  const isRemoved = await $webhooks.apiDelete(webhook.id)
  if (!isRemoved) {
    return
  }
  testResults.delete(webhook.id)
  if (openFailed.value?.id === webhook.id) {
    openFailed.value = null
  }
  await load()
}

// What the receiver answered to the last test of each webhook, until it is closed
const testResults = reactive(new Map<number, TestWebhookResponse>())
const testing = reactive(new Set<number>())
const onTest = async (webhook: WebhookItem) => {
  if (testing.has(webhook.id)) {
    return
  }
  testing.add(webhook.id)
  try {
    const response = await $webhooks.apiTest(webhook.id)
    if (response) {
      testResults.set(webhook.id, response)
    }
  } finally {
    testing.delete(webhook.id)
  }
}
// A receiver that answered with an error status got the request, so that is a warning; one that never answered failed.
const testAlert = (
  id: number,
): {
  type: 'success' | 'warning' | 'error'
  message: string
  detail: string
} => {
  const response = testResults.get(id)
  if (!response) {
    return { type: 'error', message: '', detail: '' }
  }
  switch (response.outcome) {
    case 'answered': {
      const isOk = response.status >= 200 && response.status < 300
      return {
        type: isOk ? 'success' : 'warning',
        message: isOk
          ? 'pages.settings.webhooks.testAnswered'
          : 'pages.settings.webhooks.testRefused',
        detail: `HTTP ${response.status}`,
      }
    }
    case 'failed':
      return {
        type: 'error',
        message: 'pages.settings.webhooks.testFailed',
        detail: response.error,
      }
    default: {
      const unknownOutcome: never = response
      throw new Error(`Unhandled response ${JSON.stringify(unknownOutcome)}`)
    }
  }
}

// The deliveries that used all their attempts, of one webhook at a time
const openFailed = ref<{
  id: number
  deliveries: FailedWebhookDelivery[]
} | null>(null)
const toggleFailed = async (webhook: WebhookItem) => {
  if (openFailed.value?.id === webhook.id) {
    openFailed.value = null
    return
  }
  const deliveries = await $webhooks.apiListFailed(webhook.id)
  if (deliveries) {
    openFailed.value = { id: webhook.id, deliveries }
  }
}
const onClearFailed = async (webhook: WebhookItem) => {
  const isCleared = await $webhooks.apiClearFailed(webhook.id)
  if (!isCleared) {
    return
  }
  openFailed.value = null
  await load()
}
</script>

<style scoped>
.webhook-name,
.webhook-url,
.webhook-error {
  overflow-wrap: anywhere;
}

.webhook-url,
.webhook-error {
  white-space: normal;
}
</style>
