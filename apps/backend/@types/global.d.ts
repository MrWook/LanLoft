import 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { CustomErrors } from '../src/fastify/errors/customErrors'
import type { Config } from '../src/fastify/plugins/env'
import type { JsonSchema } from '../src/types'
import type { ViewAs } from '../src/fastify/plugins/authenticate/effectivePermissions'
import PlayingService from '../src/services/Playing'
import type DownloadAgentState from '../src/helper/DownloadAgentState'
import type GamedigGameServerPoll from '../src/helper/GamedigGameServerPoll'
import type LanServerSync from '../src/helper/LanServerSync'
import type ShopReopener from '../src/helper/ShopReopener'
import type WebhookSender from '../src/helper/WebhookSender'
import type PartySimulation from '../src/services/simulation/PartySimulation'
import LiveUpdatesService from '../src/services/LiveUpdates'
import type LatestRelease from '../src/services/version/LatestRelease'
import Notifier from '../src/services/notifications/Notifier'
import type { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  CreateFile,
  ReceivedUploadPath,
  ReceiveUpload,
  RemoveFile,
  ResolvePublicFile,
} from '../src/fastify/plugins/createFile'

declare module 'fastify' {
  export interface FastifyInstance {
    config: Config
    db: MySql2Database
    customErrors: CustomErrors
    playingService: PlayingService
    // the poll of the game servers, also where createServer does not start it (the tests), as the agent's report
    // goes through it
    gameServerPoll: GamedigGameServerPoll
    downloadAgent: DownloadAgentState
    // the copy of the lan-server's players, null without APP_LAN_SERVER_DB_PATH and where createServer does not
    // sync (the tests); the archive pauses it
    lanServerSync: LanServerSync | null
    // the runner of the admin's party simulation, stopped when the server closes
    partySimulation: PartySimulation
    // reopens the shop at the time the counter named or at a window start, also where createServer does not start it
    // (the tests), as the counter route announces a reopening through it
    shopReopener: ShopReopener
    // sends the deliveries of the webhooks, also where createServer does not start it (the tests), as the test route
    // sends through it and the triggers wake it
    webhook: WebhookSender
    liveUpdates: LiveUpdatesService
    notifier: Notifier
    // the newest GitHub release, which the admin's version route compares with the running version
    latestRelease: LatestRelease
    // the public VAPID key of a working push setup, null while push is off, see plugins/notifications.ts
    pushPublicKey: string | null
    createFile: CreateFile
    receiveUpload: ReceiveUpload
    receivedUploadPath: ReceivedUploadPath
    resolvePublicFile: ResolvePublicFile
    removeFile: RemoveFile
  }
  export interface FastifyRequestContext {
    schema: JsonSchema
  }
  export interface FastifyContextConfig {
    isPermissionNeeded?: boolean
    name: string
    // published to the clients of the live updates once the route succeeded, see plugins/liveUpdates.ts
    liveUpdateTopics?: LiveUpdateTopic[]
    // the permissions the handler checks by name, which no route carries, so a group can be granted them, see
    // getGrantablePermissions.ts
    checkedPermissions?: string[]
    // further permissions any of which lets a user call the route besides `name`, each a permission of another route,
    // see authentication.ts
    alsoGrantedBy?: string[]
    // only a super user may call the route, whatever the groups hold; it is no permission to grant, see
    // authentication.ts and getGrantablePermissions.ts
    isSuperOnly?: boolean
    // the route is checked against the permissions the user really has while they view the app as a group, so the
    // logout, `me` and the routes of the view stay reachable whatever the group holds, see authentication.ts
    isViewAsExempt?: boolean
    // overrides whether the route is audited: false opts a write out, true audits a read, see plugins/auditLog.ts
    audit?: boolean
    // the keys of the body the audit log redacts besides the ones that look secret by name, such as the URL of a
    // webhook, see services/auditLog/summarizeChange.ts
    auditSecretKeys?: readonly string[]
  }
}
declare global {
  namespace NodeJS {
    interface ProcessEnv {
      APP_MYSQL_ROOT_PASSWORD: string
      APP_MYSQL_DATABASE: string
      APP_MYSQL_USER: string
      APP_MYSQL_PASSWORD: string
      APP_MYSQL_PORT: string
      APP_MYSQL_HOST: string
      APP_ADMIN_INITIAL_PASSWORD?: string
    }
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    user: {
      username: string
      userId: number
      exp: Date
      permissionGroupId: number
      // false while the user views the app as a group
      isSuper: boolean
      viewAs?: ViewAs | null
    } | null
  }
}
