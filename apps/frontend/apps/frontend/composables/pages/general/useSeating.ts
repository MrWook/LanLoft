import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'

export default function useSeating() {
  const apiBasePath = '/general/seating'
  // success texts that say what happened, the errors keep the text of their code (e.g. the seat is taken)
  const messagePath = 'pages.seating.messages'

  const apiList = async () => {
    return await useApiCall<ListSeatingPayloadSchema>(apiBasePath, {})
  }

  // sits the user down, or lets them leave their seat (null)
  const apiCheckIn = async (seatId: number | null) => {
    return await useApiCall<null>(
      `${apiBasePath}/own-seat`,
      { method: 'put', body: { seatId } },
      `${messagePath}.${seatId === null ? 'leave' : 'checkIn'}`,
    )
  }

  // the desk: sits the user on the seat
  const apiAssign = async (seatId: number, userId: number) => {
    return await useApiCall<null>(
      `${apiBasePath}/seats/${seatId}/occupant`,
      { method: 'put', body: { userId } },
      `${messagePath}.assign`,
    )
  }

  // the desk: clears the seat of the occupant it shows, which the server refuses once someone else sits there
  const apiClear = async (seatId: number, occupantUserId: number) => {
    return await useApiCall<null>(
      `${apiBasePath}/seats/${seatId}/occupant`,
      { method: 'put', body: { userId: null, occupantUserId } },
      `${messagePath}.clear`,
    )
  }

  const $permissions = usePermissions()
  const isAllowedToCheckIn = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingCheckIn')
  })
  const isAllowedToAssign = computed(() => {
    return $permissions.checkPermissionByRouteName('seatingAssign')
  })

  return {
    apiList,
    apiCheckIn,
    apiAssign,
    apiClear,
    isAllowedToCheckIn,
    isAllowedToAssign,
  }
}
