import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import type {
  AttendeeEntry,
  ListAttendeesPayloadSchema,
} from '@repo/shared/src/api/general/attendees/listAttendees.schema'

export default function useAttendees() {
  const apiBasePath = '/general/attendees'
  const $permissions = usePermissions()

  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('attendeesList')
  })

  const apiList = async () => {
    return await useApiCall<ListAttendeesPayloadSchema>(apiBasePath, {})
  }

  const attendees = ref<AttendeeEntry[]>([])
  // Vuetify's clear button sets the field to null.
  const search = ref<string | null>('')
  // tells the empty list of the first load from a list nobody is on
  const isLoaded = ref(false)

  const newestRequest = useNewestRequest()
  const load = async () => {
    const payload = await newestRequest(apiList)
    // an answer older than the newest load is dropped, a failed reload keeps the list that is shown
    if (payload) {
      attendees.value = payload.attendees
      isLoaded.value = true
    }
  }

  const filtered = computed(() => {
    const needle = (search.value ?? '').trim().toLowerCase()
    if (!needle) {
      return attendees.value
    }
    return attendees.value.filter((attendee) =>
      [
        attendee.displayName,
        attendee.username,
        attendee.clanTag,
        attendee.steam,
        attendee.discord,
        attendee.battleNet,
        attendee.epic,
        // someone looks for whoever sits at a seat or plays a game to join
        attendee.seat?.label,
        ...attendee.playing,
      ].some((value) => value?.toLowerCase().includes(needle)),
    )
  })

  return {
    isAllowedToList,
    apiList,
    load,
    attendees,
    isLoaded,
    search,
    filtered,
  }
}
