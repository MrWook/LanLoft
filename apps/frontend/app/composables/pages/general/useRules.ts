import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { ListRulesPayloadSchema } from '@repo/shared/src/api/general/rules/listRules.schema'
import type {
  CreateRuleBodySchema,
  CreateRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/createRule.schema'
import type {
  EditRuleBodySchema,
  EditRulePayloadSchema,
} from '@repo/shared/src/api/general/rules/editRule.schema'
import type { RemoveRuleParamsSchema } from '@repo/shared/src/api/general/rules/removeRule.schema'
import type { OrderRulesBodySchema } from '@repo/shared/src/api/general/rules/orderRules.schema'
import useSettings from '~/composables/useSettings'

export default function useRules() {
  const apiBasePath = '/general/rules'
  const { settings } = useSettings()
  // The page lists the rules of the party's language only, so a rule is added in it and the list is ordered in it.
  const language = computed(() => settings.value.config.language)

  const apiList = async () => {
    return await useApiCall<ListRulesPayloadSchema>(
      `${apiBasePath}?language=${language.value}`,
      {},
    )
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
  // Sends every rule of the language in the new order.
  const apiOrder = async (ids: OrderRulesBodySchema['ids']) => {
    const body: OrderRulesBodySchema = { language: language.value, ids }
    return await useApiCall<true>(`${apiBasePath}/order`, {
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
    language,
    apiList,
    apiCreate,
    apiUpdate,
    apiDelete,
    apiOrder,
    isAllowedToUpdate,
    isAllowedToDelete,
    isAllowedToAdd,
  }
}
