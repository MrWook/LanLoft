import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import {
  type ListGameServerPayloadSchema,
  type GameServerResponseTypeBox,
} from '@repo/shared/src/api/gaming/gameServer/listGameServer.schema'
import {
  type CreateGameServerBodySchema,
  type CreateGameServerPayloadSchema,
} from '@repo/shared/src/api/gaming/gameServer/createGameServer.schema'

export default function useGameServers() {
  const apiBasePath = '/gaming/game-server'

  // API Methods
  const apiList = async (): Promise<ListGameServerPayloadSchema> => {
    const response = await useApiCall<ListGameServerPayloadSchema>(
      apiBasePath,
      {},
    )
    if (!response) {
      return []
    }
    return response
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

  const apiRemove = async (id: number): Promise<void> => {
    return await useApiCall(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // Utility Methods

  /**
   * Format server display name
   */
  const getServerDisplayName = (server: GameServerResponseTypeBox): string => {
    if (server.gameServerInfo?.name) {
      return server.gameServerInfo.name
    }
    if (server.game?.gameName) {
      return `${server.game.gameName} Server`
    }
    return 'Unknown Server'
  }

  /**
   * Get server status
   */
  const getServerStatus = (
    server: GameServerListItem,
  ): 'online' | 'offline' => {
    return server.gameServerInfo ? 'online' : 'offline'
  }

  /**
   * Format socket address
   */
  const getSocketAddress = (server: GameServerResponseTypeBox): string => {
    if (server.port) {
      return `${server.ip}:${server.port}`
    }
    return server.ip
  }

  /**
   * Get player count display
   */
  const getPlayerCountDisplay = (
    server: GameServerResponseTypeBox,
  ): string | null => {
    if (server.gameServerInfo?.players !== undefined) {
      const current = server.gameServerInfo.players
      const max = server.gameServerInfo.maxPlayers
      return max ? `${current}/${max}` : `${current}`
    }
    return null
  }

  /**
   * Validate IP address format
   */
  const validateIpAddress = (ip: string): boolean => {
    const ipRegex =
      /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/
    return ipRegex.test(ip)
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
      gameId: [
        (value: number) => !!value || $i18n.t('form.validation.gameRequired'),
      ],
    }
  }

  // Permission Checks
  const $permissions = usePermissions()

  const isAllowedToList = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerList')
  })

  const isAllowedToCreate = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerCreate')
  })

  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerEdit')
  })

  const isAllowedToRemove = computed(() => {
    return $permissions.checkPermissionByRouteName('gameServerRemove')
  })

  return {
    // API methods
    apiList,
    apiCreate,
    apiEdit,
    apiRemove,
    isAllowedToList,
    isAllowedToCreate,
    isAllowedToEdit,
    isAllowedToRemove,

    // Utility methods
    getServerDisplayName,
    getServerStatus,
    getSocketAddress,
    getPlayerCountDisplay,
    validateIpAddress,
    validatePort,
    getValidationRules,
  }
}
