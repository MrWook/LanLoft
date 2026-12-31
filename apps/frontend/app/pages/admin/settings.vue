<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="settings" />
    </VCol>
    <VCol cols="12">
      <!-- While a link's tab waits for its status, the tabs must not pick their first one, which would replace the link.
        The arrows reach the tabs a phone cuts off. -->
      <VTabs
        :model-value="activeTab"
        :mandatory="activeTab === null ? false : 'force'"
        show-arrows
        data-testid="settings-tabs"
        @update:model-value="selectTab"
      >
        <VTab
          v-for="tab in tabs"
          :key="tab"
          :value="tab"
          :data-testid="`settings-tab-${tab}`"
        >
          {{ $t(`pages.settings.tabs.${tab}`) }}
          <!-- Each form has its own save, so an edit left on the other tab would be lost without a sign. Not in the colour
            of the active tab's underline, next to which it sits. -->
          <VBadge
            v-if="isUnsaved(tab)"
            dot
            inline
            color="warning"
            class="ms-1"
            :aria-label="$t('pages.settings.tabs.unsaved')"
            :title="$t('pages.settings.tabs.unsaved')"
            :data-testid="`settings-tab-unsaved-${tab}`"
          />
        </VTab>
      </VTabs>
    </VCol>
    <!-- The two forms stay rendered, so an unsaved edit in one survives a look at the other. -->
    <VCol v-show="activeTab === 'general'" cols="12">
      <!-- the update itself is run from the maintenance tab -->
      <VAlert
        v-if="
          version.status === 'ok' &&
          version.payload.isUpdateAvailable &&
          version.payload.latest
        "
        type="info"
        variant="tonal"
        class="mb-4"
        data-testid="settings-update-notice"
      >
        <p>
          {{
            $t('pages.settings.updateNotice', {
              version: version.payload.latest,
              current: version.payload.current,
            })
          }}
        </p>
        <!-- below the text rather than next to it, where a phone squeezes both -->
        <VBtn
          class="mt-2"
          variant="tonal"
          size="small"
          data-testid="settings-update-notice-open"
          @click="openMaintenance"
        >
          {{ $t('pages.settings.updateNoticeOpen') }}
        </VBtn>
      </VAlert>
      <!-- the edits are kept, so the admin decides whether to save them over the newer values or to drop them -->
      <VAlert
        v-if="isChangedMeanwhile && isGeneralUnsaved"
        type="warning"
        variant="tonal"
        class="mb-4"
        data-testid="settings-changed-meanwhile"
      >
        {{ $t('pages.settings.changedMeanwhile') }}
        <template #append>
          <VBtn variant="text" @click="loadForm">
            {{ $t('pages.settings.changedMeanwhileDiscard') }}
          </VBtn>
        </template>
      </VAlert>
      <!-- The tab names the form, so a card title would only repeat it. The groups follow the docs (guide/settings.md). -->
      <LayoutWidgetForm
        :enable-header="false"
        :btn-secondary-show="false"
        :enable-content-actions="true"
        :is-loading="isLoading"
        :is-primary-disabled="
          !isGeneralUnsaved || isShopOverlapping || isShopInvalid
        "
        btn-primary-variant="flat"
        @primary="save"
      >
        <VRow>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-party">
              {{ $t('pages.settings.groups.party') }}
            </h2>
          </VCol>
          <VCol cols="12">
            <VTextField
              v-model="form.name"
              name="name"
              :label="$t('pages.settings.name')"
              :rules="[ruleRequire]"
              :counter="PARTY_NAME_MAX_LENGTH"
              :maxlength="PARTY_NAME_MAX_LENGTH"
            />
          </VCol>
          <!-- side by side on wide screens, a single date needs no full width -->
          <VCol cols="12" md="6">
            <VTextField
              ref="lanPartyStartField"
              v-model="form.lanPartyStart"
              name="lanPartyStart"
              :label="$t('pages.settings.lanPartyStart')"
              :rules="[ruleRequire, partyDaysRule]"
              type="date"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              ref="lanPartyEndField"
              v-model="form.lanPartyEnd"
              name="lanPartyEnd"
              :label="$t('pages.settings.lanPartyEnd')"
              :rules="[ruleRequire, partyDaysRule]"
              type="date"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VSelect
              v-model="form.language"
              name="language"
              :label="$t('pages.settings.language')"
              :rules="[ruleRequire]"
              :items="languages"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VAutocomplete
              v-model="form.timeZone"
              name="timeZone"
              :label="$t('pages.settings.timeZone')"
              :hint="$t('pages.settings.timeZoneHint')"
              :rules="[ruleRequire]"
              :items="timeZones"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-accounts">
              {{ $t('pages.settings.groups.accounts') }}
            </h2>
          </VCol>
          <VCol cols="12" md="6">
            <VSwitch
              v-model="form.selfRegistration"
              name="selfRegistration"
              color="primary"
              :label="$t('pages.settings.selfRegistration')"
              :hint="$t('pages.settings.selfRegistrationHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="6">
            <VSwitch
              v-model="form.selfRegistrationApproval"
              name="selfRegistrationApproval"
              color="primary"
              :label="$t('pages.settings.selfRegistrationApproval')"
              :hint="$t('pages.settings.selfRegistrationApprovalHint')"
              :disabled="!form.selfRegistration"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-screen">
              {{ $t('pages.settings.groups.screen') }}
            </h2>
            <!-- navigator.wakeLock needs a secure context, see useWakeLock -->
            <p class="settings-group-intro">
              {{ $t('pages.settings.openScreenHint') }}
            </p>
          </VCol>
          <VCol cols="12" md="8">
            <VSelect
              v-model="form.screenPanels"
              name="screenPanels"
              :label="$t('pages.settings.screenPanels')"
              :hint="$t('pages.settings.screenPanelsHint')"
              :items="screenPanelItems"
              :rules="[screenPanelsRule]"
              multiple
              chips
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="4">
            <VTextField
              v-model.number="form.screenInterval"
              name="screenInterval"
              :label="$t('pages.settings.screenInterval')"
              :hint="$t('pages.settings.screenIntervalHint')"
              :rules="[screenIntervalRule]"
              type="number"
              min="5"
              max="300"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="8">
            <VSwitch
              v-model="form.screenQrCorner"
              name="screenQrCorner"
              color="primary"
              :label="$t('pages.settings.screenQrCorner')"
              :hint="$t('pages.settings.screenQrCornerHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <!-- a plain link: the page is public and uses its own layout, so a full page load is right -->
            <VBtn
              href="/screen"
              target="_blank"
              :prepend-icon="mdiMonitor"
              variant="tonal"
            >
              {{ $t('pages.settings.openScreen') }}
            </VBtn>
          </VCol>
          <VCol v-if="canEditScreenPanels" cols="12">
            <SettingsScreenPanels
              @update:panels="customPanels = $event"
              @removed="onScreenPanelRemoved"
            />
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-shop">
              {{ $t('pages.settings.groups.shop') }}
            </h2>
            <p class="settings-group-intro">
              <strong>{{ $t('pages.settings.shopOpeningHours') }}</strong>
              <br />
              {{ $t('pages.settings.shopOpeningHoursHint') }}
            </p>
          </VCol>
          <VCol
            v-for="(window, index) in form.shopWindows"
            :key="shopWindowKey(window)"
            cols="12"
          >
            <div
              class="shop-window"
              role="group"
              :aria-label="$t('pages.settings.shopWindowRow', { n: index + 1 })"
              data-testid="shop-window"
            >
              <VTextField
                v-model="window.from"
                :name="`shopWindowFrom${index}`"
                :label="$t('pages.settings.shopWindowFrom')"
                :rules="[shopWindowRule(window)]"
                type="time"
              />
              <VTextField
                v-model="window.until"
                :name="`shopWindowUntil${index}`"
                :label="$t('pages.settings.shopWindowUntil')"
                :rules="[shopWindowRule(window)]"
                type="time"
              />
              <VBtn
                :icon="mdiClose"
                :aria-label="$t('pages.settings.shopWindowRemove')"
                variant="text"
                data-testid="shop-window-remove"
                @click="form.shopWindows.splice(index, 1)"
              />
            </div>
          </VCol>
          <VCol v-if="isShopOverlapping" cols="12">
            <VAlert type="error" variant="tonal" data-testid="shop-overlap">
              {{ $t('pages.settings.shopWindowOverlap') }}
            </VAlert>
          </VCol>
          <VCol cols="12">
            <VBtn
              :prepend-icon="mdiPlus"
              variant="tonal"
              data-testid="shop-window-add"
              @click="form.shopWindows.push({ from: '', until: '' })"
            >
              {{ $t('pages.settings.shopWindowAdd') }}
            </VBtn>
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-home">
              {{ $t('pages.settings.groups.home') }}
            </h2>
            <p class="settings-group-intro">
              {{ $t('pages.settings.homeSectionsIntro') }}
            </p>
          </VCol>
          <VCol cols="12" md="8">
            <HomeSectionOrderList
              :sections="form.homeSections"
              :is-togglable="false"
              @move="moveHomeSection"
              @reorder="reorderHomeSections"
            />
          </VCol>
          <VCol cols="12">
            <VBtn variant="text" @click="resetHomeSections">
              {{ $t('pages.settings.homeSectionsReset') }}
            </VBtn>
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-timetable">
              {{ $t('pages.settings.groups.timetable') }}
            </h2>
          </VCol>
          <VCol cols="12" md="8">
            <VSwitch
              v-model="form.timetableShowTournaments"
              name="timetableShowTournaments"
              color="primary"
              :label="$t('pages.settings.timetableShowTournaments')"
              :hint="$t('pages.settings.timetableShowTournamentsHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <h2
              class="settings-group"
              data-testid="settings-group-notifications"
            >
              {{ $t('pages.settings.groups.notifications') }}
            </h2>
            <p class="settings-group-intro">
              {{ $t('pages.settings.quietHoursHint') }}
            </p>
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              ref="quietHoursStartField"
              v-model="form.quietHoursStart"
              name="quietHoursStart"
              :label="$t('pages.settings.quietHoursStart')"
              :rules="[quietHoursRule, quietHoursPairRule]"
              type="time"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              ref="quietHoursEndField"
              v-model="form.quietHoursEnd"
              name="quietHoursEnd"
              :label="$t('pages.settings.quietHoursEnd')"
              :rules="[quietHoursRule, quietHoursPairRule]"
              type="time"
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              v-model.number="form.helpDeskReminderMinutes"
              name="helpDeskReminderMinutes"
              :label="$t('pages.settings.helpDeskReminderMinutes')"
              :hint="$t('pages.settings.helpDeskReminderMinutesHint')"
              :rules="[helpDeskReminderMinutesRule]"
              type="number"
              min="0"
              max="120"
              persistent-hint
            />
          </VCol>
          <VCol cols="12" md="6">
            <VTextField
              v-model.number="form.dutyReminderMinutes"
              name="dutyReminderMinutes"
              :label="$t('pages.settings.dutyReminderMinutes')"
              :hint="$t('pages.settings.dutyReminderMinutesHint')"
              :rules="[dutyReminderMinutesRule]"
              type="number"
              min="0"
              max="240"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <h2 class="settings-group" data-testid="settings-group-chat">
              {{ $t('pages.settings.groups.chat') }}
            </h2>
          </VCol>
          <VCol cols="12" md="8">
            <VSwitch
              v-model="form.chatFeatureGroups"
              name="chatFeatureGroups"
              color="primary"
              :label="$t('pages.settings.chatFeatureGroups')"
              :hint="$t('pages.settings.chatFeatureGroupsHint')"
              persistent-hint
            />
          </VCol>
          <VCol v-if="canManageChatRooms" cols="12" md="8">
            <VSelect
              v-model="form.announcementsChatRoomId"
              name="announcementsChatRoom"
              :items="announcementRoomItems"
              :loading="isLoadingChatRooms"
              :label="$t('pages.settings.announcementsChatRoom')"
              :hint="$t('pages.settings.announcementsChatRoomHint')"
              persistent-hint
            />
          </VCol>
          <VCol cols="12">
            <h2
              class="settings-group"
              data-testid="settings-group-integrations"
            >
              {{ $t('pages.settings.groups.integrations') }}
            </h2>
          </VCol>
          <VCol cols="12">
            <VTextField
              v-model="form.livestreamUrl"
              name="livestreamUrl"
              :label="$t('pages.settings.livestreamUrl')"
              :hint="$t('pages.settings.livestreamUrlHint')"
              persistent-hint
            />
          </VCol>
          <VCol v-if="isLivestreamBlocked" cols="12">
            <VAlert
              type="warning"
              variant="tonal"
              data-testid="livestream-mixed-content"
            >
              {{ $t('pages.settings.livestreamUrlMixedContent') }}
            </VAlert>
          </VCol>
          <VCol cols="12">
            <!-- editable, so a token kept from an earlier party can be pasted; the button generates a new one -->
            <VTextField
              ref="tokenField"
              v-model="form.gameServerPollAgentToken"
              name="gameServerPollAgentToken"
              :label="$t('pages.settings.gameServerPollAgentToken')"
              :hint="$t('pages.settings.gameServerPollAgentTokenHint')"
              :rules="[agentTokenRule]"
              persistent-hint
              @blur="trimToken"
            >
              <template #append-inner>
                <VBtn
                  :icon="mdiKeyPlus"
                  :aria-label="
                    $t('pages.settings.gameServerPollAgentTokenGenerate')
                  "
                  :title="$t('pages.settings.gameServerPollAgentTokenGenerate')"
                  variant="text"
                  size="small"
                  @click="askGenerateToken"
                />
                <VBtn
                  :icon="mdiContentCopy"
                  :aria-label="
                    $t('pages.settings.gameServerPollAgentTokenCopy')
                  "
                  :title="$t('pages.settings.gameServerPollAgentTokenCopy')"
                  :disabled="form.gameServerPollAgentToken.trim() === ''"
                  variant="text"
                  size="small"
                  @click="copyToken"
                />
                <VBtn
                  :icon="mdiClose"
                  :aria-label="
                    $t('pages.settings.gameServerPollAgentTokenClear')
                  "
                  :title="$t('pages.settings.gameServerPollAgentTokenClear')"
                  :disabled="form.gameServerPollAgentToken === ''"
                  variant="text"
                  size="small"
                  @click="form.gameServerPollAgentToken = ''"
                />
              </template>
            </VTextField>
          </VCol>
        </VRow>
      </LayoutWidgetForm>
    </VCol>
    <VCol v-show="activeTab === 'menu'" cols="12">
      <VAlert
        v-if="isMenuChangedMeanwhile && isMenuUnsaved"
        type="warning"
        variant="tonal"
        class="mb-4"
        data-testid="settings-menu-changed-meanwhile"
      >
        {{ $t('pages.settings.menuChangedMeanwhile') }}
        <template #append>
          <VBtn variant="text" @click="loadMenu">
            {{ $t('pages.settings.changedMeanwhileDiscard') }}
          </VBtn>
        </template>
      </VAlert>
      <!-- the tab names the form; the reset goes back to the stored menu, as the tree has no other undo -->
      <LayoutWidgetForm
        :enable-header="false"
        :btn-secondary-show="isMenuUnsaved"
        :btn-secondary-text="$t('pages.settings.menuReset')"
        :enable-content-actions="true"
        :is-loading="isLoading"
        :is-primary-disabled="!isMenuUnsaved"
        btn-primary-variant="flat"
        @primary="saveMenu"
        @secondary="loadMenu"
      >
        <TreeMenu v-model="selectedMenuEntries" />
      </LayoutWidgetForm>
    </VCol>
    <!-- the receivers outside LanLoft, which have their own permission -->
    <VCol v-if="activeTab === 'webhooks'" cols="12">
      <SettingsWebhooks />
    </VCol>
    <!-- the version, the full backup and the SQL export, the restore is for super users only -->
    <VCol v-if="activeTab === 'maintenance'" cols="12">
      <div class="d-flex flex-column ga-4">
        <MaintenanceCard :version="version" :reload-version="loadVersion" />
        <SettingsStorage v-if="canSeeStorage" />
      </div>
    </VCol>
    <!-- not a setting either: it empties the data of the party and starts the next one -->
    <VCol v-if="activeTab === 'archive'" cols="12">
      <LayoutWidget
        :title="$t('pages.settings.archiveParty')"
        :enable-content-actions="true"
        data-testid="settings-archive-party"
      >
        <template #widget-content>
          {{ $t('pages.settings.archivePartyDescription') }}
        </template>
        <template #widget-content-action>
          <VSpacer />
          <VBtn
            color="error"
            :prepend-icon="mdiArchive"
            @click="isArchiveDialogOpen = true"
          >
            {{ $t('pages.settings.archiveParty') }}
          </VBtn>
        </template>
      </LayoutWidget>
    </VCol>
    <!-- it changes party data, so its tab sits next to the archive that removes it -->
    <VCol v-if="activeTab === 'simulation'" cols="12">
      <SimulationCard
        :initial-status="loadedSimulationStatus"
        @status="setSimulationStatus"
      />
    </VCol>
    <DialogArchiveParty v-if="canArchive" v-model="isArchiveDialogOpen" />
    <DialogConfirm
      v-model="isTokenConfirmOpen"
      :data="null"
      :title="$t('pages.settings.gameServerPollAgentTokenReplaceTitle')"
      :text="$t('pages.settings.gameServerPollAgentTokenReplaceText')"
      :confirm-text="$t('pages.settings.gameServerPollAgentTokenGenerate')"
      confirm-color="warning"
      @confirm="generateToken"
    />
  </VRow>
</template>

<script lang="ts" setup>
import {
  mdiArchive,
  mdiClose,
  mdiContentCopy,
  mdiKeyPlus,
  mdiMonitor,
  mdiPlus,
} from '@mdi/js'
import { useI18n } from 'vue-i18n'
import useToast from '~/composables/utils/useToast'
import LayoutWidget from '~/components/layout/Widget/LayoutWidget.vue'
import LayoutWidgetForm from '~/components/layout/Widget/LayoutWidgetForm.vue'
import LayoutWidgetPageHeader from '~/components/layout/Widget/LayoutWidgetPageHeader.vue'
import useFormRules from '~/composables/utils/useFormRules'
import { Language } from '~/types'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogArchiveParty from '~/components/pages/admin/settings/DialogArchiveParty.vue'
import useSettings from '~/composables/useSettings'
import usePermissions from '~/composables/usePermissions'
import useUser from '~/composables/useUser'
import type { Config } from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import useLanLoftVersion from '~/composables/admin/useLanLoftVersion'
import useQueryTab from '~/composables/utils/useQueryTab'
import { findClipboard } from '~/composables/utils/useCopy'
import { SCREEN_PANELS } from '~/composables/pages/general/useScreenRotation'
import SimulationCard from '~/components/pages/admin/settings/SimulationCard.vue'
import MaintenanceCard from '~/components/pages/admin/settings/MaintenanceCard.vue'
import HomeSectionOrderList from '~/components/pages/profile/HomeSectionOrderList.vue'
import SettingsStorage from '~/components/pages/admin/settings/SettingsStorage.vue'
import SettingsWebhooks from '~/components/pages/admin/settings/SettingsWebhooks.vue'
import TreeMenu from '~/components/pages/admin/settings/TreeMenu.vue'
import SettingsScreenPanels from '~/components/pages/admin/settings/SettingsScreenPanels.vue'
import useScreenPanelsAdmin from '~/composables/pages/admin/useScreenPanelsAdmin'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import {
  customPanelId,
  HOME_SECTIONS,
  isCustomPanel,
  type HomeSection,
  type OpeningWindow,
  openingHoursOverlap,
  parseOpeningHours,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import { QUIET_TIME_PATTERN } from '@repo/shared/src/api/notificationAreas'
import { generateAgentToken } from '~/utils/generateAgentToken'
import { isBlockedAsMixedContent } from '~/utils/isBlockedAsMixedContent'
import {
  activeMenuIds,
  activeMenuKeys,
  isSameMenuSelection,
  menuIdsToSave,
  mergeMenuSelection,
} from '~/utils/menuSelection'
import { loadSimulationStatus } from '~/composables/pages/admin/usePartySimulation'
import type {
  ChatRoom,
  ChatRoomsPayload,
} from '@repo/shared/src/api/admin/chatRooms/chatRooms.schema'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'
import { PARTY_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import {
  AGENT_TOKEN_MIN_LENGTH,
  AGENT_TOKEN_PATTERN,
} from '@repo/shared/src/api/admin/settings/editSettings.schema'

const { ruleRequire } = useFormRules()

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.system.settings')),
})

const { settings, menu, getSettings } = useSettings()

// The settings and the archive are separate permissions, so an admin of the settings may not be allowed to archive.
const { checkPermissionByRouteName } = usePermissions()
const { user } = useUser()
const canArchive = computed(() => checkPermissionByRouteName('partiesArchive'))
const canSeeStorage = computed(() =>
  checkPermissionByRouteName('settingsStorage'),
)
// The maintenance tab shows with any of its rights: the version, the backup, the SQL export and the storage each have
// their own permission, the restore is for super users.
const canMaintain = computed(
  () =>
    checkPermissionByRouteName('settingsVersion') ||
    canSeeStorage.value ||
    checkPermissionByRouteName('settingsBackup') ||
    checkPermissionByRouteName('settingsExportDatabase') ||
    user.value.isSuper,
)
// one request for the card of the maintenance tab and the notice of the general tab
const { version, load: loadVersion } = useLanLoftVersion()
// the page asks for the status, which the backend refuses without the permission
const canSimulate = computed(() =>
  checkPermissionByRouteName('simulationStatus'),
)
// The simulation is switched off and not running by default, so the tab only shows once the status says otherwise.
// The page asks once, in the browser like the card; while the card is open, it follows the card's poll. A failed ask
// counts as loaded, so the tab stays hidden instead of pending.
const simulation = shallowRef<
  | { state: 'loading' }
  | { state: 'loaded'; status: SimulationStatusPayload | null }
>({ state: 'loading' })
// Once shown, the tab stays for the visit: a run stopped while the simulation is switched off would otherwise take the
// open tab away under the admin's cursor, and the card says why it can't be started again.
const wasSimulationShown = ref(false)
const setSimulationStatus = (status: SimulationStatusPayload | null) => {
  simulation.value = { state: 'loaded', status }
  if (status?.available === true || status?.running === true) {
    wasSimulationShown.value = true
  }
}
// the card starts from the status the page has, instead of an empty card until its first poll
const loadedSimulationStatus = computed(() =>
  simulation.value.state === 'loaded' ? simulation.value.status : null,
)
onMounted(async () => {
  if (canManageChatRooms.value) {
    void loadChatRooms()
  }
  if (!canSimulate.value) {
    return
  }
  const status = await loadSimulationStatus()
  setSimulationStatus(status)
})
const isSimulationShown = computed(
  () => canSimulate.value && wasSimulationShown.value,
)

// The rooms come from the room admin's list, so the select shows only for whoever may manage rooms. A room that a
// feature owns is never read-only.
const canManageChatRooms = computed(() =>
  checkPermissionByRouteName('chatRoomsManage'),
)
const readOnlyRooms = shallowRef<ChatRoom[]>([])
// Until the rooms are there (or when the load failed) the select could only show the raw id of the stored room.
const isLoadingChatRooms = ref(false)
const announcementRoomItems = computed(() => [
  { title: $i18n.t('pages.settings.announcementsChatRoomNone'), value: '' },
  ...readOnlyRooms.value.map((room) => ({
    title: room.name ?? '',
    value: String(room.id),
  })),
])
const loadChatRooms = async () => {
  isLoadingChatRooms.value = true
  try {
    const response = await useApiCall<ChatRoomsPayload>('/admin/chat-rooms', {})
    readOnlyRooms.value = (response?.rooms ?? []).filter(
      (room) => room.isReadOnly && room.ownerFeature === null,
    )
  } finally {
    isLoadingChatRooms.value = false
  }
}

const canSeeWebhooks = computed(() =>
  checkPermissionByRouteName('settingsWebhooksList'),
)

// The tabs, each shown with the permission its card needs. The general settings and the menu come with the page.
const tabNames = [
  'general',
  'menu',
  'webhooks',
  'maintenance',
  'archive',
  'simulation',
] as const
type TabName = (typeof tabNames)[number]

const isAllowed = (tab: TabName) => {
  switch (tab) {
    case 'general':
    case 'menu':
      return true
    case 'webhooks':
      return canSeeWebhooks.value
    case 'maintenance':
      return canMaintain.value
    case 'archive':
      return canArchive.value
    case 'simulation':
      return isSimulationShown.value
    default: {
      const unknownTab: never = tab
      throw new Error(`Unhandled tab ${JSON.stringify(unknownTab)}`)
    }
  }
}
// a link to the simulation tab waits for the status instead of showing the general tab for a moment
const isPending = (tab: TabName) =>
  tab === 'simulation' &&
  canSimulate.value &&
  simulation.value.state === 'loading'
const { tabs, activeTab, selectTab } = useQueryTab(
  tabNames,
  isAllowed,
  isPending,
)

// every language in its own name, as language pickers usually show them
const languages = Object.values(Language).map((language) => ({
  title:
    new Intl.DisplayNames([language], { type: 'language' }).of(language) ??
    language,
  value: language,
}))

// the zones the browser knows, the server checks the chosen one against its own
const timeZones = Intl.supportedValuesOf('timeZone')

const { isAllowedToEdit: canEditScreenPanels } = useScreenPanelsAdmin()
// the custom panels as the section below the picker loaded them, empty without the right to edit them
const customPanels = ref<readonly ScreenPanelItem[]>([])
// The select keeps the order the panels were clicked in, which is the order the screen rotates in. The custom panels
// follow the fixed ones by their title. An entry of the setting the list doesn't know (no right to the list, or a
// panel deleted meanwhile) keeps a name of its own, so the form never drops it unseen.
const screenPanelItems = computed(() => {
  const titles = new Map(
    customPanels.value.map((panel) => [panel.id, panel.title]),
  )
  const custom = [...customPanels.value]
    .sort((a, b) => a.title.localeCompare(b.title))
    .map((panel) => ({ title: panel.title, value: `custom:${panel.id}` }))
  const unknown = form.value.screenPanels
    .filter(isCustomPanel)
    .filter((entry) => !titles.has(customPanelId(entry)))
    .map((entry) => ({
      title: $i18n.t('pages.settings.customPanels.unknown', {
        id: customPanelId(entry),
      }),
      value: entry,
    }))
  return [
    ...SCREEN_PANELS.map((panel) => ({
      title: $i18n.t(`pages.settings.screenPanel.${panel}`),
      value: panel,
    })),
    ...custom,
    ...unknown,
  ]
})
// the backend dropped the panel from the stored setting, the form drops it as well
const onScreenPanelRemoved = (id: number) => {
  form.value.screenPanels = form.value.screenPanels.filter(
    (entry) => !isCustomPanel(entry) || customPanelId(entry) !== id,
  )
}

// The big screen with no panel would show nothing but its idle heading, so the selection keeps at least one.
const screenPanelsRule = (value: unknown[]) =>
  value.length > 0 || $i18n.t('pages.settings.screenPanelsRequired')

const moveHomeSection = (section: HomeSection, direction: -1 | 1) => {
  const sections = [...form.value.homeSections]
  const from = sections.indexOf(section)
  const to = from + direction
  if (from === -1 || to < 0 || to >= sections.length) {
    return
  }
  sections.splice(from, 1)
  sections.splice(to, 0, section)
  form.value.homeSections = sections
}

const reorderHomeSections = (sections: readonly HomeSection[]) => {
  form.value.homeSections = [...sections]
}

const resetHomeSections = () => {
  form.value.homeSections = [...HOME_SECTIONS]
}

const screenIntervalRule = (value: unknown) =>
  (Number.isInteger(value) && Number(value) >= 5 && Number(value) <= 300) ||
  $i18n.t('pages.settings.screenIntervalRange')

const dutyReminderMinutesRule = (value: unknown) =>
  (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 240) ||
  $i18n.t('pages.settings.dutyReminderMinutesRange')

const helpDeskReminderMinutesRule = (value: unknown) =>
  (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 120) ||
  $i18n.t('pages.settings.helpDeskReminderMinutesRange')

// Both party days are calendar days as YYYY-MM-DD, which compare as text. The backend refuses an end before the start
// as well, but only as a toast after the save; here both fields show it.
const partyDaysRule = () =>
  form.value.lanPartyStart === '' ||
  form.value.lanPartyEnd === '' ||
  form.value.lanPartyEnd >= form.value.lanPartyStart ||
  $i18n.t('pages.settings.lanPartyEndBeforeStart')

// Empty means no quiet hours by default, else a time of day, as the backend checks it.
const quietHoursRule = (value: string) =>
  value === '' ||
  new RegExp(QUIET_TIME_PATTERN).test(value) ||
  $i18n.t('pages.settings.quietHoursInvalid')

// Empty switches the agent off, else the token has the length and characters the backend demands, as it checks the
// same pattern. A paste often brings a space or a line break along, so the token is trimmed before the check and the
// save.
const agentTokenRule = (value: string) =>
  new RegExp(AGENT_TOKEN_PATTERN).test(value.trim()) ||
  $i18n.t('pages.settings.gameServerPollAgentTokenInvalid', {
    min: AGENT_TOKEN_MIN_LENGTH,
  })

// With only one of the two times there would silently be no quiet hours, so both are set or both are empty.
const quietHoursPairRule = () =>
  (form.value.quietHoursStart === '') === (form.value.quietHoursEnd === '') ||
  $i18n.t('pages.settings.quietHoursPair')

const omitShopSwitch = (config: Config) => {
  const {
    shopClosed: _closed,
    shopClosedReason: _reason,
    shopReopensAt: _reopensAt,
    shopOpeningHours: _openingHours,
    ...rest
  } = config
  return rest
}

// Both times of a window are set and differ, as the backend checks it: the same time twice is no window.
const shopWindowRule = (window: OpeningWindow) => () =>
  (window.from !== '' && window.until !== '' && window.from !== window.until) ||
  $i18n.t('pages.settings.shopWindowInvalid')
// A row with an empty or equal time blocks the save, not only the field's error.
const isShopInvalid = computed(() =>
  form.value.shopWindows.some(
    (window) =>
      window.from === '' || window.until === '' || window.from === window.until,
  ),
)
// A row keeps its key when another one is removed, so it keeps its own validation state. The key is not part of the
// form, which the unsaved check compares.
const shopWindowKeys = new WeakMap<OpeningWindow, number>()
let lastShopWindowKey = 0
const shopWindowKey = (window: OpeningWindow) => {
  const known = shopWindowKeys.get(window)
  if (known !== undefined) {
    return known
  }
  lastShopWindowKey += 1
  shopWindowKeys.set(window, lastShopWindowKey)
  return lastShopWindowKey
}
const isShopOverlapping = computed(() =>
  openingHoursOverlap(
    form.value.shopWindows.filter(
      (window) => window.from !== '' && window.until !== '',
    ),
  ),
)

// A party day is a calendar day the database holds as midnight UTC, so it is read in UTC: in the device's zone a
// visitor west of Greenwich would see the day before. The form edits a copy, so a value typed and left unsaved, or a
// save the backend refused, doesn't change the header and the dates of the whole app.
const toPartyDay = (date: Date | null) =>
  (date ?? new Date()).toISOString().slice(0, 10)
// The counter's switch (shopClosed and what goes with it) isn't part of the form: it changes without this page, and a
// flip of it is no edit. Only the opening hours are, as a list of windows.
const copySettings = () => ({
  ...omitShopSwitch(settings.value.config),
  shopWindows: parseOpeningHours(settings.value.config.shopOpeningHours),
  screenPanels: [...settings.value.config.screenPanels],
  homeSections: [...settings.value.config.homeSections],
  lanPartyStart: toPartyDay(settings.value.config.lanPartyStart),
  lanPartyEnd: toPartyDay(settings.value.config.lanPartyEnd),
})
type SettingsForm = Omit<
  Config,
  | 'lanPartyStart'
  | 'lanPartyEnd'
  | 'shopClosed'
  | 'shopClosedReason'
  | 'shopReopensAt'
  | 'shopOpeningHours'
> & {
  lanPartyStart: string
  lanPartyEnd: string
  shopWindows: OpeningWindow[]
}
const form = ref<SettingsForm>(copySettings())
// Read once mounted, as the server renders without a window
const pageProtocol = ref('')
onMounted(() => {
  pageProtocol.value = window.location.protocol
})
const isLivestreamBlocked = computed(() =>
  isBlockedAsMixedContent(form.value.livestreamUrl, pageProtocol.value),
)

// A rule that compares two fields runs only on the field that changed, so the other one would keep its stale error
// until the save. Once the other field has been checked, a change of its partner checks it again.
interface ValidatedField {
  isValid: boolean | null
  validate: () => Promise<readonly string[]>
}
const lanPartyStartField = ref<ValidatedField | null>(null)
const lanPartyEndField = ref<ValidatedField | null>(null)
const quietHoursStartField = ref<ValidatedField | null>(null)
const quietHoursEndField = ref<ValidatedField | null>(null)
const revalidatePartner = (field: ValidatedField | null) => {
  if (field !== null && field.isValid !== null) {
    void field.validate()
  }
}
watch(
  () => form.value.lanPartyStart,
  () => {
    revalidatePartner(lanPartyEndField.value)
  },
)
watch(
  () => form.value.lanPartyEnd,
  () => {
    revalidatePartner(lanPartyStartField.value)
  },
)
watch(
  () => form.value.quietHoursStart,
  () => {
    revalidatePartner(quietHoursEndField.value)
  },
)
watch(
  () => form.value.quietHoursEnd,
  () => {
    revalidatePartner(quietHoursStartField.value)
  },
)

// The stored values the form started from. The unsaved marker compares the form with them rather than with the stored
// settings, which an archive or another admin may change meanwhile: that change is no edit of this admin's.
const loadedSettings = ref<SettingsForm>(copySettings())
// Set when the stored settings changed while the form held an edit, until the form is loaded again. The notice shows
// only while an edit is left, so undoing it by hand drops the notice too.
const isChangedMeanwhile = ref(false)
const loadForm = () => {
  form.value = copySettings()
  loadedSettings.value = copySettings()
  isChangedMeanwhile.value = false
}
// The quiet hours are no public setting, so settings loaded before this admin logged in (as a guest, in the login
// dialog) lack it, and saving the form would send it empty and erase it. The page therefore loads the settings with
// the rights of the admin before the form is used.
onMounted(async () => {
  await getSettings()
  loadForm()
  loadMenu()
})
const generateToken = () => {
  form.value.gameServerPollAgentToken = generateAgentToken()
}
// The stored token may be in a running poll agent's config, which the server refuses once a new one is saved, so its
// replacement is confirmed. A token that is not saved yet is no one's, and is replaced without asking.
const isTokenConfirmOpen = ref(false)
const askGenerateToken = () => {
  const token = form.value.gameServerPollAgentToken.trim()
  if (token !== '' && token === loadedSettings.value.gameServerPollAgentToken) {
    isTokenConfirmOpen.value = true
    return
  }
  generateToken()
}
// The tab button is focused, since the button of the notice is hidden with the general tab.
const openMaintenance = () => {
  selectTab('maintenance')
  document
    .querySelector<HTMLElement>('[data-testid="settings-tab-maintenance"]')
    ?.focus()
}
// A pasted token often brings a space or a line break along, which the copy button and the agent's config would keep.
const trimToken = () => {
  form.value.gameServerPollAgentToken =
    form.value.gameServerPollAgentToken.trim()
}
const toast = useToast()
const tokenField = ref<{ $el: HTMLElement } | null>(null)
// The LAN is usually served over plain http, where browsers have no clipboard api, so the selected text of the field
// is copied with execCommand there.
const copyText = async (text: string) => {
  const clipboard = findClipboard()
  if (clipboard) {
    await clipboard.writeText(text)
    return
  }
  tokenField.value?.$el.querySelector('input')?.select()
  // execCommand is the only way to copy without the clipboard api
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  if (!document.execCommand('copy')) {
    throw new Error('copy refused')
  }
}
const copyToken = async () => {
  try {
    // the buttons inside the field keep its focus, so a copy does not blur it
    trimToken()
    await copyText(form.value.gameServerPollAgentToken)
    toast.success($i18n.t('pages.settings.gameServerPollAgentTokenCopied'))
  } catch {
    // The text stays selected, so the admin can copy it by hand.
    tokenField.value?.$el.querySelector('input')?.select()
    toast.error($i18n.t('pages.settings.gameServerPollAgentTokenCopyFailed'))
  }
}
// The tree fills it on mount as well; starting from the stored menu keeps the menu tab from showing as unsaved before.
const selectedMenuEntries = ref<string[]>(activeMenuKeys(menu.value))
// The stored leaves the selection started from, which the unsaved marker compares with, as the general tab does: a
// change of the stored menu by another admin is no edit of this admin's.
const loadedMenuEntries = ref<string[]>(activeMenuKeys(menu.value))
const isMenuChangedMeanwhile = ref(false)
const loadMenu = () => {
  selectedMenuEntries.value = activeMenuKeys(menu.value)
  loadedMenuEntries.value = activeMenuKeys(menu.value)
  isMenuChangedMeanwhile.value = false
}

// Whether both records hold the same values, compared as JSON per key, since the form holds plain values and arrays.
const isSameRecord = (record: object, other: object) => {
  const otherValues = new Map(Object.entries(other))
  const entries = Object.entries(record)
  return (
    entries.length === otherValues.size &&
    entries.every(
      ([key, value]) =>
        JSON.stringify(value) === JSON.stringify(otherValues.get(key)),
    )
  )
}
const isGeneralUnsaved = computed(
  () => !isSameRecord(form.value, loadedSettings.value),
)
// The stored settings change after an archive (it renames the party and moves its days) and with every live reload. A
// form without an edit takes them over. A form with one keeps the edited fields and takes the new values into the
// others, so a save sends only what this admin changed instead of the values the form was loaded with.
const storedSettings = computed(copySettings)
watch(storedSettings, (stored) => {
  if (isSameRecord(stored, loadedSettings.value)) {
    return
  }
  if (!isGeneralUnsaved.value) {
    loadForm()
    return
  }
  const loaded = new Map(Object.entries(loadedSettings.value))
  const edits = Object.fromEntries(
    Object.entries(form.value).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(loaded.get(key)),
    ),
  )
  form.value = Object.assign(copySettings(), edits)
  loadedSettings.value = copySettings()
  // A save of this admin's that is reloaded live leaves no edit behind, so there is nothing to tell.
  isChangedMeanwhile.value = isGeneralUnsaved.value
})
const isMenuUnsaved = computed(
  () =>
    !isSameMenuSelection(selectedMenuEntries.value, loadedMenuEntries.value),
)
// The same for the menu: a clean selection takes the stored menu over, an edited one keeps the leaves this admin ticked
// or unticked and takes the others from the stored menu, so a save doesn't revert another admin's change.
const storedMenuEntries = computed(() => activeMenuKeys(menu.value))
watch(storedMenuEntries, (stored) => {
  if (isSameMenuSelection(stored, loadedMenuEntries.value)) {
    return
  }
  if (!isMenuUnsaved.value) {
    loadMenu()
    return
  }
  selectedMenuEntries.value = mergeMenuSelection(
    selectedMenuEntries.value,
    loadedMenuEntries.value,
    stored,
  )
  loadedMenuEntries.value = [...stored]
  isMenuChangedMeanwhile.value = isMenuUnsaved.value
})
// An edit left in either form is lost on leaving the page, so the admin is asked first. A change of the tab only
// changes the query, which is no leave.
const hasUnsavedEdits = computed(
  () => isGeneralUnsaved.value || isMenuUnsaved.value,
)
onBeforeRouteLeave(
  () =>
    !hasUnsavedEdits.value ||
    window.confirm($i18n.t('pages.settings.leaveConfirm')),
)
// A reload or a closed tab skips the router, so the browser asks with its own text. Without a target vueuse listens on
// the window, and on the server, which has none, not at all.
useEventListener('beforeunload', (event: BeforeUnloadEvent) => {
  if (hasUnsavedEdits.value) {
    event.preventDefault()
  }
})
const isUnsaved = (tab: TabName) => {
  switch (tab) {
    case 'general':
      return isGeneralUnsaved.value
    case 'menu':
      return isMenuUnsaved.value
    // the webhooks save in their dialog
    case 'webhooks':
    case 'maintenance':
    case 'archive':
    case 'simulation':
      return false
    default: {
      const unknownTab: never = tab
      throw new Error(`Unhandled tab ${JSON.stringify(unknownTab)}`)
    }
  }
}
const isArchiveDialogOpen = ref(false)

const isLoading = ref(false)
const save = async () => {
  isLoading.value = true
  const response = await useApiCall('/admin/settings', {
    method: 'put',
    body: {
      settings: {
        lanPartyStart: form.value.lanPartyStart,
        lanPartyEnd: form.value.lanPartyEnd,
        language: form.value.language,
        name: form.value.name,
        livestreamUrl: form.value.livestreamUrl,
        timeZone: form.value.timeZone,
        selfRegistration: String(form.value.selfRegistration),
        selfRegistrationApproval: String(form.value.selfRegistrationApproval),
        screenPanels: form.value.screenPanels.join(','),
        screenInterval: String(form.value.screenInterval),
        screenQrCorner: String(form.value.screenQrCorner),
        chatFeatureGroups: String(form.value.chatFeatureGroups),
        timetableShowTournaments: String(form.value.timetableShowTournaments),
        announcementsChatRoomId: form.value.announcementsChatRoomId,
        homeSections: form.value.homeSections.join(','),
        quietHoursStart: form.value.quietHoursStart,
        quietHoursEnd: form.value.quietHoursEnd,
        helpDeskReminderMinutes: String(form.value.helpDeskReminderMinutes),
        dutyReminderMinutes: String(form.value.dutyReminderMinutes),
        shopOpeningHours: form.value.shopWindows
          .map((window) => `${window.from}-${window.until}`)
          .join(','),
        gameServerPollAgentToken: form.value.gameServerPollAgentToken.trim(),
      },
      // The menu has its own tab and save, so this one sends the stored menu as it is rather than an unsaved selection
      // there.
      menu: activeMenuIds(menu.value),
    },
  })
  // the stored settings, menu activations included, so the next save starts from them
  if (response) {
    await getSettings()
    loadForm()
  }

  isLoading.value = false
}

// The route takes every setting as optional, so the menu is saved without them. Only the stored state is reloaded:
// copying the settings into the form again would drop an unsaved edit of the general tab.
const saveMenu = async () => {
  isLoading.value = true
  const response = await useApiCall('/admin/settings', {
    method: 'put',
    body: {
      settings: {},
      menu: menuIdsToSave(selectedMenuEntries.value, menu.value),
    },
  })
  if (response) {
    await getSettings()
    loadMenu()
  }

  isLoading.value = false
}
</script>

<style scoped>
/* below the card's title size, as the tab above names the form */
.settings-group {
  font-size: 1rem;
  font-weight: 600;
}
.shop-window {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.settings-group-intro {
  margin-top: 4px;
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}
</style>
