import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import { type ListRulesPayloadSchema } from '@repo/shared/src/api/general/rules/listRules.schema'
import {
  type CreateRuleBodySchema,
  type CreateRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/createRule.schema'
import {
  type EditRuleBodySchema,
  type EditRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/editRule.schema'
import { type RemoveRuleParamsSchema } from '@repo/shared/src/api/general/rules/removeRule.schema'
import useSettings from '~/composables/useSettings'

export default function useRules() {
  const apiBasePath = '/general/rules'
  const { settings } = useSettings()

  const apiList = async () => {
    const response = await useApiCall<ListRulesPayloadSchema>(
      `${apiBasePath}?language=${settings.value.config.language}`,
      {},
    )
    if (!response) {
      return []
    }
    return response
  }

  const apiCreate = async (body: Omit<CreateRuleBodySchema, 'id'>) => {
    return await useApiCall<CreateRulePayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiUpdate = async (
    id: number,
    body: Omit<EditRuleBodySchema, 'id'>,
  ) => {
    return await useApiCall<EditRulePayloadSchema>(`${apiBasePath}/${id}`, {
      method: 'put',
      body,
    })
  }
  const apiDelete = async (id: number) => {
    return await useApiCall<RemoveRuleParamsSchema>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  const $permissions = usePermissions()
  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('rulesEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('rulesDelete')
  })
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('rulesCreate')
  })

  return {
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
  }
}
