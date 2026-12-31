import Fastify from 'fastify'
import { ajvFilePlugin } from '@fastify/multipart'
import { stdTimeFunctions, stdSerializers } from 'pino'
import path from 'node:path'
import pluginAutoload from '@fastify/autoload'
import { sql } from 'drizzle-orm'
import pluginRegister from './fastify/plugins'
import { addStorableDateFormats } from './fastify/storableDateFormats'
import PlayingService from './services/Playing'
import EtiPlayersRepository from './db/repository/EtiPlayers'
import EtiGameSessionsRepository from './db/repository/EtiGameSessions'
import GameServersRepository from './db/repository/GameServers'
import GameSearchRepository from './db/repository/GameSearch'
import DownloadAgentState from './helper/DownloadAgentState'
import GamedigGameServerPoll from './helper/GamedigGameServerPoll'
import watchAgentOnline from './helper/watchAgentOnline'
import gameServerStatusOptions from './helper/gameServerStatusOptions'
import GameSearchCloser from './helper/GameSearchCloser'
import LanServerSync from './helper/LanServerSync'
import PartiesRepository from './db/repository/Parties'
import AuditLogPruner from './helper/AuditLogPruner'
import MarkupImageSweeper from './helper/MarkupImageSweeper'
import { removeMarkedMarkupImages } from './services/markup/markupImages'
import StorageWatcher, {
  STORAGE_LOW_ALERTED_NAME,
} from './helper/StorageWatcher'
import { readDiskSpace } from './services/storage/storageUsage'
import { formatBytes } from './services/storage/formatBytes'
import AuditLogRepository from './db/repository/AuditLog'
import AnnouncementScheduler from './helper/AnnouncementScheduler'
import ScheduledAnnouncementsRepository from './db/repository/ScheduledAnnouncements'
import postAnnouncementToChat from './services/announcements/postAnnouncementToChat'
import sendAnnouncement, {
  skipLateAnnouncement,
} from './services/announcements/sendAnnouncement'
import TimetableReminder from './helper/TimetableReminder'
import HelpDeskReminder from './helper/HelpDeskReminder'
import isHelpDeskActive from './services/helpDesk/isHelpDeskActive'
import DutyShiftReminder from './helper/DutyShiftReminder'
import DutyShiftsRepository from './db/repository/DutyShifts'
import ShopReopener from './helper/ShopReopener'
import WebhookSender from './helper/WebhookSender'
import WebhookDeliveriesRepository from './db/repository/WebhookDeliveries'
import announcementWebhooks from './services/webhooks/announcementWebhooks'
import assertPublicAddress from './services/webhooks/assertPublicAddress'
import createPublicFetch from './services/webhooks/publicFetch'
import findHelpDeskRecipients from './routes/general/help-desk/helper/findHelpDeskRecipients'
import HelpDeskTicketsRepository from './db/repository/HelpDeskTickets'
import UsersRepository from './db/repository/Users'
import ServerSecretsRepository from './db/repository/ServerSecrets'
import PermissionsRepository from './db/repository/Permissions'
import {
  ADMIN_PERMISSION_GROUP_NAME,
  ORGA_PERMISSION_GROUP_NAME,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import TimetableRemindersRepository from './db/repository/TimetableReminders'
import TournamentRemindersRepository from './db/repository/TournamentReminders'
import { isShowingTimetableTournaments } from './routes/gaming/timetable/helper/findTimetableTournaments'
import SettingsRepository, { DEFAULT_TIME_ZONE } from './db/repository/Settings'
import PartySimulation from './services/simulation/PartySimulation'
import trustProxy from './helper/trustProxy'
import { NotificationKey } from './services/notifications/messages'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { isRestoreRunning } from './services/backup/restoreLock'

interface CreateServerOptions {
  // Only the running app (src/startServer.ts) polls the game servers, the tests and the
  // visual regression tests keep the server info they stored
  pollGameServers?: boolean
  // Only the running app closes the stale game searches, the tests and the visual regression
  // tests keep the searches they seeded
  closeStaleGameSearches?: boolean
  // Only the running app sends the timetable reminders, the tests don't notify anybody on their own
  remindTimetable?: boolean
  // Only the running app reminds about help requests nobody took, the tests don't notify anybody on their own
  remindHelpDesk?: boolean
  // Only the running app reminds about duty shifts, the tests don't notify anybody on their own
  remindDuty?: boolean
  // Only the running app reopens the shop at the time the counter named, the tests don't notify anybody on their own
  reopenShop?: boolean
  // Only the running app sends the scheduled announcements, the tests keep the pending ones they stored
  sendScheduledAnnouncements?: boolean
  // Only the running app prunes the audit log, the tests keep the rows they wrote
  pruneAuditLog?: boolean
  // Only the running app removes the pasted images no text named for three days, the tests keep the files they stored
  sweepMarkupImages?: boolean
  // Only the running app watches the free space and warns the admins, the tests don't notify anybody on their own
  watchStorage?: boolean
  // Only the running app copies the lan-server's players, and only with APP_LAN_SERVER_DB_PATH set; the tests keep
  // the sessions they stored
  syncLanServer?: boolean
  // Only the running app sends the deliveries of the webhooks, the tests keep the ones they stored
  sendWebhooks?: boolean
}

const createServer = async ({
  pollGameServers = false,
  closeStaleGameSearches = false,
  remindTimetable = false,
  remindHelpDesk = false,
  remindDuty = false,
  reopenShop = false,
  sendScheduledAnnouncements = false,
  pruneAuditLog = false,
  sweepMarkupImages = false,
  watchStorage = false,
  syncLanServer = false,
  sendWebhooks = false,
}: CreateServerOptions = {}) => {
  const formatters = {
    level(label: string) {
      return { level: label }
    },
  }
  const fastify = Fastify({
    logger: {
      // read here, as the logger exists before @fastify/env loads the config; agents' test runs turn it off
      // (tests/setup/setupVitest.ts)
      level: process.env.APP_LOG_LEVEL ?? 'info',
      timestamp: stdTimeFunctions.isoTime,
      base: undefined,
      messageKey: 'message',

      formatters,
      serializers: {
        error: stdSerializers.err,
      },
    },

    ajv: {
      // Adds the file plugin to help @fastify/swagger schema generation
      plugins: [ajvFilePlugin],
      // A date-time or day the routes can't turn into a date, or MariaDB can't store, is a validation error
      onCreate: addStorableDateFormats,
    },
    // behind the proxy of docker-compose.yml every connection comes from it, so request.ip, which the login
    // attempts and the ETI reports go by, has to come from its X-Forwarded-For; read here like the log level
    trustProxy: trustProxy(process.env.APP_TRUST_PROXY),
  })

  await fastify.register(pluginRegister)

  fastify.decorate(
    'playingService',
    new PlayingService(
      new EtiPlayersRepository(fastify.db),
      new EtiGameSessionsRepository(fastify.db),
    ),
  )
  fastify.playingService.onUpdate(() => {
    fastify.liveUpdates.publish([LiveUpdateTopic.PLAYING])
  })
  // The presence holds who is playing and who set do not disturb in memory, so it reads both once from before the start;
  // every change after it publishes PLAYING, which reloads the players, or goes through setDoNotDisturb.
  fastify.addHook('onListen', async () => {
    await fastify.liveUpdates.reloadPlaying()
    await fastify.liveUpdates.loadDoNotDisturb()
  })

  // The downloads page links to the agent's copy only while the agent is online, so its flips are news to it too.
  const checkAgentOnline = watchAgentOnline(
    () => gamedigGameServerPoll.isAgentOnline(),
    () => {
      fastify.liveUpdates.publish([LiveUpdateTopic.DOWNLOADS])
    },
  )
  // The one poll of the servers, which the routes ask to run now after a change, so a click never queries every
  // server on its own. It always exists, as the agent's report and pollNow go through it too; only the running app
  // starts its interval.
  const gamedigGameServerPoll = new GamedigGameServerPoll(
    new GameServersRepository(fastify.db),
    {
      log: fastify.log,
      ...gameServerStatusOptions(fastify),
      onPolled: () => {
        fastify.liveUpdates.publish([LiveUpdateTopic.GAME_SERVERS])
        checkAgentOnline()
      },
      readAgentToken: () =>
        new SettingsRepository(fastify.db)
          .findValue('gameServerPollAgentToken')
          .then((value) => value ?? ''),
    },
  )
  fastify.decorate('gameServerPoll', gamedigGameServerPoll)

  // The last report of the download agent, kept in memory only like the heartbeat. A report that aged or was cleared
  // takes the LAN links off the downloads page, like a flip of the heartbeat.
  fastify.decorate(
    'downloadAgent',
    new DownloadAgentState(() => {
      fastify.liveUpdates.publish([LiveUpdateTopic.DOWNLOADS])
    }),
  )
  fastify.addHook('onClose', async () => {
    fastify.downloadAgent.stopAging()
  })

  // The copy of the lan-server's players, decorated before the routes so the archive can pause it.
  const lanServerDbPath = fastify.config.APP_LAN_SERVER_DB_PATH
  const lanServerSync =
    syncLanServer && lanServerDbPath
      ? new LanServerSync(lanServerDbPath, {
          players: new EtiPlayersRepository(fastify.db),
          sessions: new EtiGameSessionsRepository(fastify.db),
          parties: new PartiesRepository(fastify.db),
          log: fastify.log,
          onChanged: () => {
            fastify.liveUpdates.publish([LiveUpdateTopic.PLAYING])
          },
        })
      : null
  fastify.decorate('lanServerSync', lanServerSync)

  // Decorated before the routes, as the counter route announces a reopening through it; only the running app starts
  // its timer.
  const shopReopener = new ShopReopener({
    settings: new SettingsRepository(fastify.db),
    findRecipientIds: async () =>
      await new PermissionsRepository(fastify.db).findActiveHolderIds(
        'ordersCreate',
      ),
    notifier: {
      notify: (...args) => fastify.notifier.notify(...args),
    },
    publish: (topics) => {
      fastify.liveUpdates.publish(topics)
    },
    log: fastify.log,
  })
  fastify.decorate('shopReopener', shopReopener)

  // Decorated before the routes, as the test route sends through it and the triggers wake it; only the running app
  // starts it, a wake before does nothing.
  const webhookSender = new WebhookSender({
    deliveries: new WebhookDeliveriesRepository(fastify.db),
    fetch: createPublicFetch(),
    assertPublic: assertPublicAddress,
    // A restore replaces the deliveries, see services/backup/databaseClient.ts; the lock stays until the restart
    // unless the restore failed before it dropped a table
    isPaused: isRestoreRunning,
    log: fastify.log,
  })
  fastify.decorate('webhook', webhookSender)

  // The dots are escaped, as an unescaped one let the hook pattern take helper/finishedWebhook.ts for a hook
  await fastify.register(pluginAutoload, {
    dir: path.join(__dirname, 'routes'),
    matchFilter: /\.route\.ts$/,
    options: {
      prefix: 'api',
    },
    autoHooks: true,
    autoHooksPattern: /\.hook\.ts$/,
    cascadeHooks: true,
  })

  // healthy once the database answers, so a container check sees a backend that lost it
  fastify.get('/.well-known/server-health', async () => {
    await fastify.db.execute(sql`select 1`)
  })

  if (pollGameServers) {
    fastify.addHook('onListen', async () => {
      // the stored info is from before the start, not awaited as unreachable servers take a while
      void gamedigGameServerPoll.handlePolling().catch((error: unknown) => {
        fastify.log.error({ err: error }, 'Polling the game servers failed')
      })
      await gamedigGameServerPoll.startPoll()
    })
  }
  // Registered whatever pollGameServers says, as a create or edit of a server runs a poll through pollNow even when
  // the interval never started. It runs before the onClose hook of the drizzle plugin, which closes the database
  // connection a running poll still needs, as the onClose hooks run in reverse order of registration; stopPoll waits
  // for the first poll and one of pollNow too, and returns at once when none runs.
  fastify.addHook('onClose', async () => {
    await gamedigGameServerPoll.stopPoll()
  })

  if (lanServerSync) {
    fastify.addHook('onListen', async () => {
      // copies what the lan-server stored while the app was down, not awaited as nothing waits for it
      void lanServerSync.syncNow()
      lanServerSync.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running sync still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await lanServerSync.stop()
    })
  }

  if (closeStaleGameSearches) {
    const gameSearchCloser = new GameSearchCloser(
      new GameSearchRepository(fastify.db),
      {
        onClosed: async (closed) => {
          fastify.liveUpdates.publish([LiveUpdateTopic.GAME_SEARCH])
          for (const search of closed) {
            await fastify.notifier.notify(
              search.userIds,
              NotificationKey.GAME_SEARCH_CLOSED,
              { game: search.game },
            )
          }
        },
        onError: (error) => {
          fastify.log.error(
            { err: error },
            'Closing stale game searches failed',
          )
        },
      },
    )
    fastify.addHook('onListen', async () => {
      // closes what went stale while the app was down, not awaited as nothing waits for it
      void gameSearchCloser.closeNow()
      gameSearchCloser.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running close still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await gameSearchCloser.stop()
    })
  }

  if (pruneAuditLog) {
    const auditLogPruner = new AuditLogPruner(
      new AuditLogRepository(fastify.db),
      (error) => {
        fastify.log.error({ err: error }, 'Pruning the audit log failed')
      },
    )
    fastify.addHook('onListen', async () => {
      // prunes what expired while the app was down, not awaited as nothing waits for it
      void auditLogPruner.pruneNow()
      auditLogPruner.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running prune still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await auditLogPruner.stop()
    })
  }

  if (sweepMarkupImages) {
    const markupImageSweeper = new MarkupImageSweeper(
      (cutoff) => removeMarkedMarkupImages(fastify, cutoff),
      (error) => {
        fastify.log.error({ err: error }, 'Removing unnamed images failed')
      },
    )
    fastify.addHook('onListen', async () => {
      // removes what passed its grace period while the app was down, not awaited as nothing waits for it
      void markupImageSweeper.sweepNow()
      markupImageSweeper.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a running sweep still
    // needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await markupImageSweeper.stop()
    })
  }

  if (watchStorage) {
    const storageWatcher = new StorageWatcher({
      readDisk: () =>
        readDiskSpace(fastify.config.APP_STATIC.uploadPaths.uploadPath),
      notifyLow: async ({ free, total }) => {
        const recipients = await new UsersRepository(
          fastify.db,
        ).findActiveIdsByGroupNames([ADMIN_PERMISSION_GROUP_NAME])
        return await fastify.notifier.notify(
          recipients,
          NotificationKey.STORAGE_LOW,
          { free: formatBytes(free), total: formatBytes(total) },
        )
      },
      loadAlerted: async () => {
        const value = await new ServerSecretsRepository(fastify.db).find(
          STORAGE_LOW_ALERTED_NAME,
        )
        return value !== null
      },
      saveAlerted: async (isAlerted) => {
        const repository = new ServerSecretsRepository(fastify.db)
        if (isAlerted) {
          await repository.put(
            STORAGE_LOW_ALERTED_NAME,
            new Date().toISOString(),
          )
          return
        }
        await repository.remove(STORAGE_LOW_ALERTED_NAME)
      },
      onError: (error) => {
        fastify.log.error({ err: error }, 'Checking the free storage failed')
      },
    })
    fastify.addHook('onListen', async () => {
      // the first check alerts only when no alert is recorded since the disk was last fine, so a restart while low warns
      // nobody twice; not awaited as nothing waits
      void storageWatcher.checkNow()
      storageWatcher.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running check still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await storageWatcher.stop()
    })
  }

  if (remindTimetable) {
    const timetableReminder = new TimetableReminder({
      repository: new TimetableRemindersRepository(fastify.db),
      tournamentRepository: new TournamentRemindersRepository(fastify.db),
      showTournaments: async () =>
        await isShowingTimetableTournaments(new SettingsRepository(fastify.db)),
      notifier: {
        notify: (...args) => fastify.notifier.notify(...args),
      },
      timeZone: async () =>
        (await new SettingsRepository(fastify.db).findValue('timeZone')) ??
        DEFAULT_TIME_ZONE,
      log: fastify.log,
    })
    fastify.addHook('onListen', async () => {
      // the state is in the database, so a restart sends nothing twice; not awaited as nothing waits for it
      void timetableReminder.runNow()
      timetableReminder.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running poll still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await timetableReminder.stop()
    })
  }

  if (remindHelpDesk) {
    const helpDeskReminder = new HelpDeskReminder({
      tickets: new HelpDeskTicketsRepository(fastify.db),
      settings: new SettingsRepository(fastify.db),
      isActive: async () => await isHelpDeskActive(fastify.db),
      notifier: {
        notify: (...args) => fastify.notifier.notify(...args),
      },
      findDutyUserIds: async (now, askerId) =>
        await findHelpDeskRecipients(fastify.db, now, askerId),
      findOrgaUserIds: async () =>
        await new UsersRepository(fastify.db).findActiveIdsByGroupNames([
          ORGA_PERMISSION_GROUP_NAME,
        ]),
      log: fastify.log,
    })
    fastify.addHook('onListen', () => {
      // the stage is in the database, so a restart sends nothing twice
      helpDeskReminder.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a running tick still
    // needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await helpDeskReminder.stop()
    })
  }

  if (remindDuty) {
    const dutyShiftReminder = new DutyShiftReminder({
      shifts: new DutyShiftsRepository(fastify.db),
      settings: new SettingsRepository(fastify.db),
      notifier: {
        notify: (...args) => fastify.notifier.notify(...args),
      },
      findUnheldRecipientIds: async () =>
        await new UsersRepository(fastify.db).findActiveIdsByGroupNames([
          ADMIN_PERMISSION_GROUP_NAME,
          ORGA_PERMISSION_GROUP_NAME,
        ]),
      log: fastify.log,
    })
    fastify.addHook('onListen', () => {
      // the marks are in the database, so a restart sends nothing twice
      dutyShiftReminder.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a running tick still
    // needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await dutyShiftReminder.stop()
    })
  }

  if (reopenShop) {
    fastify.addHook('onListen', async () => {
      // what came due while the app was down reopens now; not awaited as nothing waits for it
      void shopReopener.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a running tick still
    // needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await shopReopener.stop()
    })
  }

  if (sendWebhooks) {
    fastify.addHook('onListen', async () => {
      // the deliveries left from before a restart go out now
      webhookSender.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a running send still
    // needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await webhookSender.stop()
    })
  }

  if (sendScheduledAnnouncements) {
    const scheduledAnnouncements = new ScheduledAnnouncementsRepository(
      fastify.db,
    )
    const sendDependencies = {
      notifier: fastify.notifier,
      scheduled: scheduledAnnouncements,
      settings: new SettingsRepository(fastify.db),
      publish: (topics: LiveUpdateTopic[]) => {
        fastify.liveUpdates.publish(topics)
      },
      log: fastify.log,
      postToChat: async (input: {
        authorId: number | null
        message: string
      }) => {
        await postAnnouncementToChat(fastify, input)
      },
      ...announcementWebhooks(fastify),
    }
    const announcementScheduler = new AnnouncementScheduler({
      repository: scheduledAnnouncements,
      send: async (entry) => await sendAnnouncement(sendDependencies, entry),
      skipLate: async (entry) =>
        await skipLateAnnouncement(sendDependencies, entry),
      log: fastify.log,
    })
    fastify.addHook('onListen', async () => {
      // what came due while the app was down goes out now; not awaited as nothing waits for it
      void announcementScheduler.runNow()
      announcementScheduler.start()
    })
    // runs before the onClose hook of the drizzle plugin, which closes the database connection a
    // running pass still needs, as the onClose hooks run in reverse order of registration
    fastify.addHook('onClose', async () => {
      await announcementScheduler.stop()
    })
  }

  fastify.decorate('partySimulation', new PartySimulation(fastify))
  // runs before the onClose hook of the drizzle plugin, which closes the database connection a
  // running tick still needs, as the onClose hooks run in reverse order of registration
  fastify.addHook('onClose', async () => {
    await fastify.partySimulation.stop()
  })

  await fastify.ready()
  fastify.swagger()
  return fastify
}

export default createServer
