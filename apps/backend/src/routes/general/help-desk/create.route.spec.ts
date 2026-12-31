import fs from 'node:fs'
import fsPromises from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest'
import type { FastifyInstance } from 'fastify'
import pluginMultipart from '@fastify/multipart'
import { HELP_DESK_IMAGE_MAX_BYTES } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import FilesRepository from '../../../db/repository/Files'
import createFilePlugin from '../../../fastify/plugins/createFile'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import SeatingRepository from '../../../db/repository/Seating'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  ATTENDEE,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import * as findHelpDeskRecipients from './helper/findHelpDeskRecipients'
import createRoute from './create.route'
import HelpDeskTicketsTestRepository from '~/tests/db/repositories/HelpDeskTicketsTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import getDrizzleClient, {
  type DrizzleSetup,
} from '~/tests/setup/getDrizzleClient'
import type { ErrorBody } from '~/tests/utils/errorBody'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])

describe('POST /general/help-desk', () => {
  let createMock: MockInstance<HelpDeskTicketsRepository['create']>
  let notifyMock: MockInstance<Notifier['notify']>
  let removeRowMock: MockInstance<FilesRepository['remove']>
  let uploadPath: string
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles, and the route schema is a
  // module-level object, so a second app would reject every file
  let app: FastifyInstance

  beforeAll(async () => {
    uploadPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath }))
    await app.register(createFilePlugin)
    await app.register(pluginMultipart, {
      limits: { fileSize: Infinity },
      attachFieldsToBody: true,
      sharedSchemaId: '#multipartSharedSchema',
      onFile(part) {
        return app.receiveUpload(this, part)
      },
    })
    app.addHook('onRequest', async (request) => {
      request.user = ATTENDEE
    })
    app.register(createRoute, { prefix: '/help-desk' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
    fs.rmSync(uploadPath, { recursive: true, force: true })
  })

  afterEach(() => {
    fs.rmSync(path.join(uploadPath, '.private', 'help-desk'), {
      recursive: true,
      force: true,
    })
    fs.mkdirSync(path.join(uploadPath, '.private', 'help-desk'), {
      recursive: true,
    })
  })

  const form = ({
    category = 'network',
    text = 'need a cable',
    image,
  }: {
    category?: string
    text?: string
    image?: { content: Buffer; filename: string; type: string }
  } = {}) => {
    const body = new FormData()
    body.append('category', category)
    body.append('text', text)
    if (image) {
      body.append(
        'image',
        new Blob([image.content], { type: image.type }),
        image.filename,
      )
    }
    return body
  }
  const png = { content: PNG, filename: 'photo.png', type: 'image/png' }

  const send = async (body: FormData = form()) =>
    await app.inject({ method: 'POST', url: '/help-desk', payload: body })

  const storedFiles = () =>
    fs.readdirSync(path.join(uploadPath, '.private', 'help-desk'))

  beforeEach(() => {
    createMock = vi
      .spyOn(HelpDeskTicketsRepository.prototype, 'create')
      .mockResolvedValue(9)
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countUnclosedByUser',
    ).mockResolvedValue(0)
    vi.spyOn(SeatingRepository.prototype, 'findSeatLabelOf').mockResolvedValue(
      'A3',
    )
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
      storedUser({ id: 5, username: 'user1', nickname: 'Nick' }),
    )
    vi.spyOn(FilesRepository.prototype, 'create').mockImplementation(
      async (data) => ({ id: 31, ...data }),
    )
    removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([7])
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should refuse an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/help-desk',
      payload: form({ image: png }),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createMock).not.toHaveBeenCalled()
    expect(storedFiles()).toEqual([])
  })

  it('should need helpDeskCreate, publish HELP_DESK and limit to 5 in 15 minutes', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'helpDeskCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.HELP_DESK],
          multipartOptions: {
            limits: { fileSize: HELP_DESK_IMAGE_MAX_BYTES, files: 1 },
          },
          rateLimit: expect.objectContaining({
            max: 5,
            timeWindow: '15 minutes',
          }) as unknown,
        },
      },
    ])
  })

  it('refuses the category password', async () => {
    const response = await send(form({ category: 'password' }))

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('stores one without', async () => {
    const response = await send(form({ text: '  need a cable ' }))

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      userId: 5,
      category: 'network',
      text: 'need a cable',
      seatLabel: 'A3',
      imageFileId: null,
      createdAt: expect.any(Date) as Date,
    })
    expect(storedFiles()).toEqual([])
  })

  it('stores a request with a picture', async () => {
    const response = await send(form({ image: png }))

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ imageFileId: 31 }),
    )
    expect(storedFiles()).toHaveLength(1)
    expect(storedFiles()[0]).toMatch(/^[0-9a-f-]{36}\.png$/)
  })

  it('refuses a wrong type', async () => {
    const response = await send(
      form({
        image: { content: PNG, filename: 'clip.gif', type: 'image/gif' },
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderImageType)
    expect(createMock).not.toHaveBeenCalled()
    expect(storedFiles()).toEqual([])
  })

  it('refuses a file that is not an image by its bytes', async () => {
    const response = await send(
      form({
        image: { ...png, content: Buffer.from('<svg onload="alert(1)"/>') },
      }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderImageType)
    expect(createMock).not.toHaveBeenCalled()
    expect(storedFiles()).toEqual([])
  })

  it('stops a 9 MiB upload at the limit of the route', async () => {
    // The stat check of the stored picture is the second line of defence, so it must not be what answers.
    const statSpy = vi.spyOn(fsPromises, 'stat')
    const response = await send(
      form({
        image: {
          ...png,
          content: Buffer.concat([
            PNG,
            Buffer.alloc(HELP_DESK_IMAGE_MAX_BYTES),
          ]),
        },
      }),
    )

    expect(response.statusCode).toBe(413)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskImageTooLarge,
    )
    expect(statSpy).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
    expect(storedFiles()).toEqual([])
  })

  it('removes the written file when the insert fails', async () => {
    createMock.mockRejectedValue(new Error('down'))

    const response = await send(form({ image: png }))

    expect(response.statusCode).toBe(500)
    expect(storedFiles()).toEqual([])
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(31)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('notifies the duty with the seat', async () => {
    await send()

    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [7],
      NotificationKey.HELP_DESK_REQUEST,
      { displayName: 'Nick', seat: 'A3', text: 'need a cable' },
      5,
    )
  })

  it('creates the ticket without a notification when nobody is on duty', async () => {
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([])

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledOnce()
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('sends the text without a seat', async () => {
    vi.spyOn(SeatingRepository.prototype, 'findSeatLabelOf').mockResolvedValue(
      null,
    )

    await send()

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ seatLabel: null }),
    )
    expect(notifyMock).toHaveBeenCalledWith(
      [7],
      NotificationKey.HELP_DESK_REQUEST_NO_SEAT,
      expect.objectContaining({ displayName: 'Nick', text: 'need a cable' }),
      5,
    )
  })

  it('refuses a fourth open ticket before it stores the picture', async () => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countUnclosedByUser',
    ).mockResolvedValue(3)

    const response = await send(form({ image: png }))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.helpDeskTooManyOpen)
    expect(createMock).not.toHaveBeenCalled()
    expect(notifyMock).not.toHaveBeenCalled()
    expect(storedFiles()).toEqual([])
  })

  it('refuses a blank text', async () => {
    const response = await send(form({ text: '   ' }))

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('limits one user to 5 tickets in 15 minutes', async () => {
    const limited = await setupFastify()
    limited.decorate('config', createTestConfig({ uploadPath }))
    await limited.register(createFilePlugin)
    await limited.register(pluginMultipart, {
      attachFieldsToBody: true,
      sharedSchemaId: '#multipartSharedSchema',
      onFile(part) {
        return limited.receiveUpload(this, part)
      },
    })
    await registerRateLimit(limited)
    limited.addHook('onRequest', async (req) => {
      req.user = ATTENDEE
    })
    limited.register(createRoute, { prefix: '/help-desk' })
    const ask = async () =>
      await limited.inject({
        method: 'POST',
        url: '/help-desk',
        payload: form({ category: 'other', text: 'help' }),
      })

    for (let i = 0; i < 5; i++) {
      expect((await ask()).statusCode).toBe(200)
    }
    const sixth = await ask()
    expect(sixth.statusCode).toBe(429)
    expect(sixth.json<ErrorBody>().code).toBe(ErrorCodes.tooManyRequests)
  })
})

describe('POST /general/help-desk against the database', () => {
  let drizzleSetup: DrizzleSetup
  let app: FastifyInstance
  let userId: number
  const createdTicketIds: number[] = []

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    const group = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    const user = await new UsersTestRepository(drizzleSetup.db).seedEntry({
      permissionGroupId: group.id,
    })
    userId = user.id
    app = await setupFastify({ db: drizzleSetup.db })
    await app.register(pluginMultipart, {
      attachFieldsToBody: true,
      sharedSchemaId: '#multipartSharedSchema',
      onFile(part) {
        return app.receiveUpload(this, part)
      },
    })
    app.addHook('onRequest', async (request) => {
      request.user = { ...ATTENDEE, userId }
    })
    app.register(createRoute, { prefix: '/help-desk' })
    await app.ready()
  })

  afterAll(async () => {
    const tickets = new HelpDeskTicketsTestRepository(drizzleSetup.db)
    await tickets.deleteEntries(createdTicketIds)
    await new UsersTestRepository(drizzleSetup.db).deleteEntry(userId)
    await app.close()
    await drizzleSetup.stop()
  })

  it('lets a user with three password requests naming them create a ticket', async () => {
    vi.spyOn(findHelpDeskRecipients, 'default').mockResolvedValue([])
    const tickets = new HelpDeskTicketsRepository(drizzleSetup.db)
    for (let i = 0; i < 3; i++) {
      createdTicketIds.push(
        await tickets.createPasswordRequest({
          claimedName: 'someone',
          userId,
          seatLabel: null,
          text: '',
        }),
      )
    }
    const body = new FormData()
    body.append('category', 'network')
    body.append('text', 'need a cable')

    const response = await app.inject({
      method: 'POST',
      url: '/help-desk',
      payload: body,
    })

    expect(response.statusCode).toBe(200)
    createdTicketIds.push(response.json<{ id: number }>().id)
  })
})
