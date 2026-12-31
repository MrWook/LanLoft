<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="dialogTitle"
    :is-edit="isEdit"
    @save="onSave"
    @edit="onEdit"
  >
    <template #default>
      <VForm ref="formRef" v-model="isFormValid">
        <VRow>
          <VCol cols="12">
            <!-- a pick from the list only: the list of servers joins the games on this id, so a typed one would hide the server -->
            <VAutocomplete
              v-model="model.gamedigId"
              :items="gameOptions"
              item-title="name"
              item-value="gamedigId"
              :label="$t('pages.gaming.server.dialog.game')"
              :rules="validationRules.gamedigId"
              :loading="gamesLoading === 'pending'"
              :return-object="false"
              required
              clearable
            />
          </VCol>

          <!-- IP Address -->
          <VCol cols="12" md="8">
            <VTextField
              v-model="model.ip"
              :label="$t('pages.gaming.server.dialog.ip')"
              :maxlength="GAME_SERVER_IP_MAX_LENGTH"
              :rules="validationRules.ip"
              type="text"
              required
              placeholder="192.168.1.100"
            />
          </VCol>

          <!-- Port -->
          <VCol cols="12" md="4">
            <VTextField
              v-model.number="model.port"
              :label="$t('pages.gaming.server.dialog.port')"
              :rules="validationRules.port"
              type="number"
              placeholder="27015"
              min="1"
              max="65535"
            />
          </VCol>

          <!-- Custom Server Checkbox -->
          <VCol cols="12">
            <VCheckbox
              v-model="model.customServer"
              :label="$t('pages.gaming.server.dialog.customServer')"
              color="primary"
            >
              <template #label>
                <div>
                  <div>{{ $t('pages.gaming.server.dialog.customServer') }}</div>
                  <div class="text-caption text-grey">
                    {{ $t('pages.gaming.server.dialog.customServerHint') }}
                  </div>
                </div>
              </template>
            </VCheckbox>
          </VCol>

          <!-- Server Preview (when editing) -->
          <VCol v-if="isEdit && selectedGame" cols="12">
            <VCard variant="outlined" class="pa-3">
              <VCardTitle class="text-subtitle-1 pa-0 mb-2">
                {{ $t('pages.gaming.server.dialog.preview') }}
              </VCardTitle>
              <VCardText class="pa-0">
                <div class="mb-1">
                  <strong>{{ $t('pages.gaming.server.dialog.game') }}:</strong>
                  {{ selectedGame.name }}
                </div>
                <div class="mb-1">
                  <strong>
                    {{ $t('pages.gaming.server.dialog.address') }}:
                  </strong>
                  {{ model.ip }}{{ model.port ? `:${model.port}` : '' }}
                </div>
                <div>
                  <strong>{{ $t('pages.gaming.server.dialog.type') }}:</strong>
                  {{
                    model.customServer
                      ? $t('pages.gaming.server.dialog.custom')
                      : $t('pages.gaming.server.dialog.monitored')
                  }}
                </div>
              </VCardText>
            </VCard>
          </VCol>
        </VRow>
      </VForm>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { ref, computed, watch } from 'vue'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import useFillOnOpen from '~/composables/utils/useFillOnOpen'
import useGameServers from '~/composables/pages/gaming/useGameServers'
import useGames from '~/composables/admin/useGames'
import type { LayoutWidgetFormProps } from '~/components/layout/Widget/layoutWidgetForm.props'
import {
  GAME_SERVER_IP_MAX_LENGTH,
  type CreateGameServerBodySchema,
} from '@repo/shared/src/api/gaming/gameServer/createGameServer.schema'
import type { ListGameServerEntry } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import type { VFormRef } from '~/types'

export interface Props extends LayoutWidgetFormProps {
  modelValue: boolean
  data?: ListGameServerEntry
}

const props = defineProps<Props>()
const $emit = defineEmits(['update:modelValue', 'save', 'edit'])

const isDialogOpen = useModelWrapper<boolean>(props)
const $gameServers = useGameServers()
const $games = useGames()
const $i18n = useI18n()

const formRef = ref<VFormRef | null>(null)
const isFormValid = ref(false)

const isEdit = computed(() => Boolean(props.data))

const dialogTitle = computed(() => {
  return isEdit.value
    ? $i18n.t('pages.gaming.server.dialog.editTitle')
    : $i18n.t('pages.gaming.server.dialog.addTitle')
})

const model = ref<CreateGameServerBodySchema>({
  gamedigId: '',
  ip: '',
  port: '',
  customServer: false,
})

// Loaded in the browser, as the closed dialog needs no games on the server, and with its own key, since the admin
// games page keeps the whole list under 'games-list'. Only the games gamedig knows, with the fields the form shows.
const { data: gameOptions, status: gamesLoading } = await useAsyncData(
  'server-dialog-games',
  async () => {
    const games = await $games.apiList()
    return (games ?? []).flatMap(({ name, gamedigId }) => {
      return gamedigId ? [{ name, gamedigId }] : []
    })
  },
  {
    server: false,
    default: () => [],
  },
)

const selectedGame = computed(() => {
  if (!model.value.gamedigId) return null
  return gameOptions.value.find(
    (game) => game.gamedigId === model.value.gamedigId,
  )
})

// Validation rules
const validationRules = $gameServers.getValidationRules()

// Methods
const resetForm = () => {
  model.value = {
    gamedigId: '',
    ip: '',
    port: '',
    customServer: false,
  }
  if (formRef.value) {
    formRef.value.resetValidation()
  }
}

const dialogClose = () => {
  isDialogOpen.value = false
  resetForm()
}

// Watch for data changes (edit mode)
useFillOnOpen(props, (newData: ListGameServerEntry | undefined) => {
  if (newData) {
    model.value = {
      gamedigId: newData.gamedigId,
      ip: newData.ip,
      port: newData.port,
      customServer: newData.customServer,
    }
  } else {
    resetForm()
  }
})

// Form submission handlers
const onSave = async () => {
  if (!formRef.value) return

  const { valid } = await formRef.value.validate()
  if (!valid) return

  const response = await $gameServers.apiCreate(model.value)
  if (response) {
    $emit('save', {
      ...model.value,
      id: response.id,
    })
    dialogClose()
  }
}

const onEdit = async () => {
  if (!formRef.value || !props.data) return

  const { valid } = await formRef.value.validate()
  if (!valid) return

  const success = await $gameServers.apiEdit(props.data.id, model.value)
  if (success) {
    $emit('edit', {
      ...model.value,
      id: props.data.id,
    })
    dialogClose()
  }
}
</script>
