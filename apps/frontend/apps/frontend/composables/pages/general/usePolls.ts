import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListPollsPayloadSchema } from '@repo/shared/src/api/general/poll/listPolls.schema'
import {
  type CreatePollBodySchema,
  type CreatePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/createPoll.schema'
import {
  type EditPollBodySchema,
  type EditPollPayloadSchema,
} from '@repo/shared/src/api/general/poll/editPoll.schema'
import { type RemovePollPayloadSchema } from '@repo/shared/src/api/general/poll/removePoll.schema'
import { type ClosePollPayloadSchema } from '@repo/shared/src/api/general/poll/closePoll.schema'
import {
  type VotePollBodySchema,
  type VotePollPayloadSchema,
} from '@repo/shared/src/api/general/poll/votePoll.schema'

export default function usePolls() {
  const apiBasePath = '/general/poll'

  const apiList = async () => {
    return await useApiCall<ListPollsPayloadSchema>(apiBasePath, {})
  }

  const apiCreate = async (body: CreatePollBodySchema) => {
    return await useApiCall<CreatePollPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (id: number, body: EditPollBodySchema) => {
    return await useApiCall<EditPollPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<RemovePollPayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // own success texts, the generic ones talk about editing and adding
  const apiClose = async (id: number) => {
    return await useApiCall<ClosePollPayloadSchema>(
      `${apiBasePath}/${id}/close`,
      { method: 'put' },
      'pages.poll.closeMessage',
    )
  }

  const apiVote = async (id: number, body: VotePollBodySchema) => {
    return await useApiCall<VotePollPayloadSchema>(
      `${apiBasePath}/${id}/vote`,
      { method: 'post', body },
      'pages.poll.voteMessage',
    )
  }

  const $permissions = usePermissions()
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('pollCreate')
  })
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('pollEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('pollDelete')
  })
  const isAllowedToClose = computed(() => {
    return $permissions.checkPermissionByRouteName('pollClose')
  })
  const isAllowedToVote = computed(() => {
    return $permissions.checkPermissionByRouteName('pollVote')
  })

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    apiClose,
    apiVote,
    isAllowedToAdd,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToClose,
    isAllowedToVote,
  }
}
