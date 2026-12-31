<template>
  <VMenu v-if="isAllowed" location="bottom end">
    <template #activator="{ props: menuProps }">
      <VBtn
        v-bind="menuProps"
        icon
        :aria-label="$t('pages.doNotDisturb.label')"
        :aria-pressed="isActive"
        data-testid="do-not-disturb-menu"
      >
        <VIcon
          :icon="isActive ? mdiMinusCircle : mdiMinusCircleOutline"
          :color="isActive ? 'error' : undefined"
        />
        <VTooltip activator="parent" location="bottom">
          {{
            $t(
              isActive
                ? 'pages.doNotDisturb.active'
                : 'pages.doNotDisturb.label',
            )
          }}
        </VTooltip>
      </VBtn>
    </template>
    <VList density="compact">
      <VListItem
        v-for="choice in choices"
        :key="choice.key"
        :title="$t(`pages.doNotDisturb.${choice.key}`)"
        :data-testid="`do-not-disturb-${choice.testId}`"
        @click="choose(choice.until)"
      />
    </VList>
  </VMenu>
</template>

<script lang="ts" setup>
import { mdiMinusCircle, mdiMinusCircleOutline } from '@mdi/js'
import {
  DO_NOT_DISTURB_FOREVER,
  type DoNotDisturbBody,
} from '@repo/shared/src/api/profile/doNotDisturb.schema'
import usePermissions from '~/composables/usePermissions'
import usePresence from '~/composables/usePresence'
import useUser from '~/composables/useUser'
import useApiCall from '~/composables/utils/useApiCall'

const HOUR_MS = 60 * 60 * 1000
const MORNING_HOUR = 10

const { user } = useUser()
const { checkPermissionByRouteName } = usePermissions()
const { presenceOf } = usePresence()

const isAllowed = computed(() => checkPermissionByRouteName('doNotDisturb'))
// The presence list knows whether it holds right now; without the right to see it, the button simply doesn't tell.
const isActive = computed(() =>
  user.value.userId === null
    ? false
    : (presenceOf(user.value.userId)?.doNotDisturb ?? false),
)

// The next 10:00 in the time of the browser, as the attendee reads the clock they sit in front of: today's before
// 10:00, so a choice after midnight ends the same morning and not a day later, and tomorrow's from then on
const nextMorning = (now: Date) =>
  new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getHours() < MORNING_HOUR ? now.getDate() : now.getDate() + 1,
    MORNING_HOUR,
  )

// The times are worked out when the attendee picks, not when the menu renders, so an open page doesn't offer a stale hour.
const choices = [
  {
    key: 'oneHour',
    testId: 'one-hour',
    until: () => new Date(Date.now() + HOUR_MS).toISOString(),
  },
  {
    key: 'untilMorning',
    testId: 'morning',
    until: () => nextMorning(new Date()).toISOString(),
  },
  {
    key: 'untilOff',
    testId: 'forever',
    until: () => DO_NOT_DISTURB_FOREVER,
  },
  { key: 'off', testId: 'off', until: () => null },
] as const

const choose = async (until: () => DoNotDisturbBody['until']) => {
  await useApiCall(
    '/profile/do-not-disturb',
    { method: 'put', body: { until: until() } },
    'pages.doNotDisturb',
  )
}
</script>
