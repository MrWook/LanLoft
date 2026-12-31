import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { ListGameServerPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import type { GameServerHistoryPayloadSchema } from '@repo/shared/src/api/gaming/gameServer/gameServerHistory.schema'
import type {
  CreateGameServerBodySchema,
  CreateGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/createGameServer.schema'

export default function useGameServers() {
  const apiBasePath = '/gaming/game-server'

  // API Methods
  const apiList = async (): Promise<ListGameServerPayloadSchema | null> => {
    return await useApiCall<ListGameServerPayloadSchema>(apiBasePath, {})
  }

  const apiHistory = async (
    id: number,
    hours: number,
  ): Promise<GameServerHistoryPayloadSchema | null> => {
    return await useApiCall<GameServerHistoryPayloadSchema>(
      `${apiBasePath}/${id}/history`,
      { query: { hours } },
    )
  }

  const apiCreate = async (
    body: CreateGameServerBodySchema,
  ): Promise<CreateGameServerPayloadSchema | null> => {
    return await useApiCall<CreateGameServerPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  const apiEdit = async (
    id: number,
    body: CreateGameServerBodySchema,
  ): Promise<CreateGameServerPayloadSchema | null> => {
    return await useApiCall<CreateGameServerPayloadSchema>(
      `${apiBasePath}/${id}`,
      {
        method: 'put',
        body,
      },
    )
  }

  const apiDelete = async (id: number) => {
    return await useApiCall(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // GameDig resolves a hostname as well, and a LAN often names its servers (cs.lan). An address of digits only is
  // read as IPv4, so a typo like 192.168.1 is refused instead of taken for a hostname.
  const validateIpAddress = (address: string): boolean => {
    const ipv4Regex =
      /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/
    if (/^[\d.]+$/.test(address)) {
      return ipv4Regex.test(address)
    }
    const hostnameRegex =
      /^(?=.{1,253}$)[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?)*$/i
    return hostnameRegex.test(address)
  }

  /**
   * Validate port number
   */
  const validatePort = (port: number): boolean => {
    return port >= 1 && port <= 65535
  }

  /**
   * Create form validation rules
   */
  const getValidationRules = () => {
    const $i18n = useI18n()

    return {
      ip: [
        (value: string) => !!value || $i18n.t('form.validation.ipRequired'),
        (value: string) =>
          validateIpAddress(value) || $i18n.t('form.validation.ipInvalid'),
      ],
      port: [
        (value: number) =>
          !value || validatePort(value) || $i18n.t('form.validation.portRange'),
      ],
      gamedigId: [
        (value: number) => !!value || $i18n.t('form.validation.gameRequired'),
      ],
    }
  }

  // Permission Checks
  const $permissions = usePermissions()

  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerCreate')
  })

  const isAllowedToUpdate = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerEdit')
  })

  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerDelete')
  })

  return {
    // API methods
    apiList,
    apiHistory,
    apiCreate,
    apiEdit,
    apiDelete,
    isAllowedToAdd,
    isAllowedToUpdate,
    isAllowedToDelete,

    // Utility methods
    validateIpAddress,
    validatePort,
    getValidationRules,
  }
}
