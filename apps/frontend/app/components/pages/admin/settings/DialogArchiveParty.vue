<template>
  <VDialog
    v-model="isOpen"
    max-width="600px"
    :fullscreen="xs"
    scrollable
    persistent
  >
    <VCard data-testid="archive-party-dialog">
      <VCardTitle>{{ $t('pages.settings.archive.title') }}</VCardTitle>

      <VCardText v-if="carryOver" data-testid="archive-done">
        <VAlert type="success" class="mb-4">
          {{ $t('pages.settings.archive.done') }}
        </VAlert>
        <div class="text-subtitle-2 mb-1">
          {{ $t('pages.settings.archive.carriedOver.title') }}
        </div>
        <ul class="ml-4 mb-4" data-testid="archive-carried-over">
          <li v-for="item in CARRIED_ITEMS" :key="item">
            {{ $t(`pages.settings.archive.carriedOver.${item}`) }}:
            <strong :data-testid="`archive-carried-${item}`">
              {{ carryOver.carriedOver[item] }}
            </strong>
          </li>
        </ul>
        <VAlert
          v-if="carryOver.leftOut.length"
          type="warning"
          data-testid="archive-left-out"
        >
          <div>{{ $t('pages.settings.archive.leftOut.title') }}</div>
          <ul class="ml-4 mt-1">
            <li
              v-for="(entry, index) in carryOver.leftOut"
              :key="`${index}-${entry.kind}-${entry.title}`"
            >
              <strong>{{ entry.title }}</strong>
              ({{
                $t(
                  `pages.settings.archive.leftOut.${entry.kind}`,
                  { count: entry.count },
                  entry.count,
                )
              }}),
              {{ $d(new Date(entry.start), 'dateDayTime') }}
            </li>
          </ul>
        </VAlert>
      </VCardText>

      <VCardText v-else>
        <VAlert type="info" class="mb-4" data-testid="archive-carry-over-hint">
          {{ $t('pages.settings.archive.carryOverHint') }}
        </VAlert>

        <VAlert type="warning" class="mb-4" data-testid="archive-warning">
          <div>{{ $t('pages.settings.archive.warning') }}</div>
          <ul class="ml-4 my-1" data-testid="archive-deleted">
            <li v-for="item in DELETED_ITEMS" :key="item">
              {{ $t(`pages.settings.archive.deleted.${item}`) }}
            </li>
          </ul>
          <div class="mb-1">{{ $t('pages.settings.archive.kept') }}</div>
          <div>{{ $t('pages.settings.archive.export') }}</div>
        </VAlert>

        <VAlert
          v-if="!canExport"
          type="error"
          class="mb-4"
          data-testid="archive-export-needed"
        >
          {{ $t('pages.settings.archive.exportNeeded') }}
        </VAlert>

        <VAlert
          v-if="hasOpenMoney"
          type="error"
          class="mb-4"
          data-testid="archive-open-money"
        >
          <strong>{{ $t('pages.settings.archive.openMoneyTitle') }}</strong>
          <template v-if="live?.money">
            <div>
              {{ $t('pages.settings.archive.outstanding') }}:
              {{ $n(outstanding / 100, 'currency') }}
            </div>
            <div v-if="debt !== 0">
              {{ $t('pages.settings.archive.debt') }}:
              {{ $n(debt / 100, 'currency') }}
            </div>
            <div>
              {{ $t('pages.settings.archive.unpaid') }}:
              {{ $n(unpaid / 100, 'currency') }}
            </div>
            <div v-if="openItems !== 0" data-testid="archive-open-orders">
              {{ $t('pages.settings.archive.openOrders') }}:
              {{ openItems }}
            </div>
          </template>
          <div v-else data-testid="archive-open-money-hidden">
            {{ $t('pages.settings.archive.openMoneyHidden') }}
          </div>
          <VCheckbox
            v-model="acceptOpenMoney"
            :label="$t('pages.settings.archive.acceptOpenMoney')"
            hide-details
          />
        </VAlert>

        <VAlert
          v-if="openLoans.length"
          type="info"
          class="mb-4"
          data-testid="archive-open-loans"
        >
          <strong>{{ $t('pages.settings.archive.openLoansTitle') }}</strong>
          <div>{{ $t('pages.settings.archive.openLoansHint') }}</div>
          <ul class="ml-4">
            <li v-for="loan in openLoans" :key="loan.id">
              {{
                $t('pages.settings.archive.openLoanEntry', {
                  title: loan.title,
                  owner: loan.owner,
                  borrower: loan.borrower,
                })
              }}
            </li>
          </ul>
        </VAlert>

        <div class="text-subtitle-2 mb-2">
          {{ $t('pages.settings.archive.nextParty') }}
        </div>
        <VTextField
          v-model="nextName"
          :label="$t('pages.settings.archive.nextName')"
          :rules="[ruleRequire]"
          :counter="PARTY_NAME_MAX_LENGTH"
          :maxlength="PARTY_NAME_MAX_LENGTH"
        />
        <VRow>
          <VCol cols="12" sm="6">
            <VTextField
              v-model="nextStart"
              type="date"
              :label="$t('pages.settings.archive.nextStart')"
              :rules="[ruleRequire]"
            />
          </VCol>
          <VCol cols="12" sm="6">
            <VTextField
              v-model="nextEnd"
              type="date"
              :label="$t('pages.settings.archive.nextEnd')"
              :rules="[ruleRequire]"
              :error-messages="
                isEndValid
                  ? []
                  : [$t('pages.settings.archive.endNotBeforeStart')]
              "
            />
          </VCol>
        </VRow>

        <VTextField
          v-model="typedName"
          :label="$t('pages.settings.archive.confirmLabel')"
          :hint="$t('pages.settings.archive.confirm', { name: currentName })"
          persistent-hint
          autocomplete="off"
          data-testid="archive-confirm-name"
        />
      </VCardText>

      <VCardActions>
        <VSpacer />
        <VBtn v-if="carryOver" variant="outlined" @click="close">
          {{ $t('form.close') }}
        </VBtn>
        <VBtn
          v-if="!carryOver"
          variant="outlined"
          :disabled="isLoading"
          @click="close"
        >
          {{ $t('form.cancel') }}
        </VBtn>
        <VBtn
          v-if="!carryOver"
          color="error"
          :loading="isLoading"
          :disabled="!canSubmit"
          @click="archive"
        >
          {{ $t('pages.settings.archive.submit') }}
        </VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<script lang="ts" setup>
import { useDisplay } from 'vuetify'
import useDatabaseExport from '~/composables/admin/useDatabaseExport'
import useParties from '~/composables/pages/general/useParties'
import usePermissions from '~/composables/usePermissions'
import useSettings from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useFormRules from '~/composables/utils/useFormRules'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  type ArchivePartyPayload,
  type CarryOverResultPayload,
  PARTY_NAME_MAX_LENGTH,
} from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import type { OpenLoansPayload } from '@repo/shared/src/api/admin/parties/openLoans.schema'

const { ruleRequire } = useFormRules()
const { xs } = useDisplay()

// What the wipe takes with it, in the order of the list (`wipeParty.ts` on the server).
const DELETED_ITEMS = [
  'playing',
  'tournaments',
  'orders',
  'polls',
  'announcements',
  'timetable',
  'seats',
  'gameSearch',
  'board',
  'duty',
  'helpDesk',
  'feedback',
  'serverHistory',
  'attendance',
] as const

// The counts of what the archive carried over, in the order of the list.
const CARRIED_ITEMS = ['timetable', 'dutyShifts', 'dutySeries'] as const

const isOpen = defineModel<boolean>()

const { settings, getSettings } = useSettings()
const { live, load } = useParties()
const { exportDatabase } = useDatabaseExport()
const { checkPermissionByRouteName } = usePermissions()

// The archive downloads the dump before the wipe, and the export route refuses a group without its permission, so
// the dialog says so up front instead of failing with a toast after the admin filled it in.
const canExport = computed(() =>
  checkPermissionByRouteName('settingsExportDatabase'),
)

const isLoading = ref(false)
const typedName = ref('')
const acceptOpenMoney = ref(false)
// The recap carries the money only for a holder of the order report, so an admin without it learns of open money
// from the refused archive.
const isOpenMoneyRefused = ref(false)
const nextName = ref('')
const nextStart = ref('')
const nextEnd = ref('')
// The name to type is the one of the party at the time the dialog opened.
const currentName = ref('')
const openLoans = ref<OpenLoansPayload['loans']>([])
// What the archive carried over and left out. While it is set the dialog shows it instead of the form, until closed.
const carryOver = ref<CarryOverResultPayload | null>(null)

const outstanding = computed(() => {
  return live.value?.money?.balance.outstanding ?? 0
})
// A host below 0 after a canceled food run owes money, which nets against no balance
const debt = computed(() => {
  return live.value?.money?.balance.debt ?? 0
})
const unpaid = computed(() => {
  return (live.value?.money?.revenue ?? []).reduce(
    (sum, row) => sum + row.unpaidTotal,
    0,
  )
})
// An order still ordered or ready may be paid or charged to a balance already, while the revenue counts only the done
// ones, so the archive refuses it as open money too.
const openItems = computed(() => {
  return (live.value?.money?.itemTotals ?? []).reduce(
    (sum, row) => sum + row.ordered + row.ready,
    0,
  )
})
const hasOpenMoney = computed(() => {
  return (
    isOpenMoneyRefused.value ||
    outstanding.value !== 0 ||
    debt.value !== 0 ||
    unpaid.value !== 0 ||
    openItems.value !== 0
  )
})
const isEndValid = computed(() => {
  // A party of one day starts and ends on the same day.
  return !nextStart.value || !nextEnd.value || nextEnd.value >= nextStart.value
})
const canSubmit = computed(() => {
  return (
    !isLoading.value &&
    canExport.value &&
    // The open money comes with the recap, so the warning about it must have had its chance to show.
    live.value !== null &&
    currentName.value !== '' &&
    typedName.value === currentName.value &&
    nextName.value.trim() !== '' &&
    nextStart.value !== '' &&
    nextEnd.value !== '' &&
    isEndValid.value &&
    (!hasOpenMoney.value || acceptOpenMoney.value)
  )
})

const loadOpenLoans = async () => {
  const payload = await useApiCall<OpenLoansPayload>(
    '/admin/parties/open-loans',
    {},
  )
  // A failed reload keeps the loans that are shown.
  if (payload) {
    openLoans.value = payload.loans
  }
}

// The money and the loans come from two routes that don't wait on each other.
const loadWarnings = async () => {
  await Promise.all([load(), loadOpenLoans()])
}

// Money is settled and things are lent or returned while the dialog is open, so the warnings follow the changes
// instead of showing what was open when it opened.
useLiveUpdates([LiveUpdateTopic.ORDERS, LiveUpdateTopic.BOARD], async () => {
  if (isOpen.value) {
    await loadWarnings()
  }
})

watch(
  isOpen,
  async (open) => {
    if (!open) {
      return
    }
    carryOver.value = null
    typedName.value = ''
    acceptOpenMoney.value = false
    isOpenMoneyRefused.value = false
    currentName.value = settings.value.config.name
    nextName.value = settings.value.config.name
    // The next party has days of its own, so the fields start empty instead of with the days that are ending.
    nextStart.value = ''
    nextEnd.value = ''
    // The recap of an earlier opening may hold money that was settled since, so it does not count until it reloaded.
    live.value = null
    openLoans.value = []
    await loadWarnings()
  },
  { immediate: true },
)

const close = () => {
  isOpen.value = false
}

const archive = async () => {
  if (!canSubmit.value) {
    return
  }
  isLoading.value = true
  // The wipe cannot be undone, so the dump has to be on the disk before it.
  const exported = await exportDatabase()
  if (!exported) {
    isLoading.value = false
    return
  }
  const result = await useApiCall<ArchivePartyPayload>(
    '/admin/parties/archive',
    {
      method: 'post',
      body: {
        name: nextName.value.trim(),
        start: nextStart.value,
        end: nextEnd.value,
        acceptOpenMoney: acceptOpenMoney.value,
      },
    },
    'pages.settings.archive',
    (code) => {
      if (code === 'partyOpenMoney') {
        isOpenMoneyRefused.value = true
        // The recap behind the amounts may predate the money the server found, so the alert shows them afresh.
        void load()
      }
      // The toast still explains the refusal, the alert only lists the open money.
      return false
    },
  )
  isLoading.value = false
  if (result) {
    carryOver.value = {
      carriedOver: result.carriedOver,
      leftOut: result.leftOut,
    }
    await getSettings()
  }
}
</script>
