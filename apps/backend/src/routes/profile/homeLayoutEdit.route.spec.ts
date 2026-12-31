import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { describe, expect, it, vi } from 'vitest'
import HomeLayoutsRepository from '../../db/repository/HomeLayouts'
import setupFastify from '../../../tests/setup/setupFastify'

import route from './homeLayoutEdit.route'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async () => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.register(route)
  await app.ready()
  return app
}

// The repository answers what it stored, so the route's answer is the repository's re-read layout.
const mockSave = () =>
  vi
    .spyOn(HomeLayoutsRepository.prototype, 'save')
    .mockImplementation(async (_userId, layout) => layout)

const reordered = [...HOME_SECTIONS].reverse()

describe('PUT /profile/home-layout', () => {
  it('should store the order and the hidden sections and answer them', async () => {
    const saveMock = mockSave()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/home-layout',
      payload: { order: reordered, hiddenSections: ['faq', 'rules'] },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      order: reordered,
      hiddenSections: ['faq', 'rules'],
    })
    expect(saveMock).toHaveBeenCalledWith(5, {
      order: reordered,
      hiddenSections: ['faq', 'rules'],
    })
  })

  it('should answer the default for no order and nothing hidden', async () => {
    const saveMock = mockSave()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/home-layout',
      payload: { order: null, hiddenSections: [] },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ order: null, hiddenSections: [] })
    expect(saveMock).toHaveBeenCalledWith(5, {
      order: null,
      hiddenSections: [],
    })
  })

  it.each([
    ['an order of nine', { order: HOME_SECTIONS.slice(1), hiddenSections: [] }],
    [
      'a doubled section in the order',
      {
        order: [...HOME_SECTIONS.slice(1), HOME_SECTIONS[1]],
        hiddenSections: [],
      },
    ],
    [
      'the announcements in the order',
      {
        order: [...HOME_SECTIONS.slice(1), 'announcements'],
        hiddenSections: [],
      },
    ],
    [
      'the sponsors in the order',
      { order: [...HOME_SECTIONS.slice(1), 'sponsors'], hiddenSections: [] },
    ],
    [
      'the announcements hidden',
      { order: null, hiddenSections: ['announcements'] },
    ],
    ['the sponsors hidden', { order: null, hiddenSections: ['sponsors'] }],
    [
      'a doubled hidden section',
      { order: null, hiddenSections: ['faq', 'faq'] },
    ],
  ])('should refuse %s', async (_name, payload) => {
    const saveMock = mockSave()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/home-layout',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(saveMock).not.toHaveBeenCalled()
  })

  // Fastify's AJV removes what the schema doesn't name instead of refusing the request.
  it('should drop an extra property before it reaches the repository', async () => {
    const saveMock = mockSave()
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/home-layout',
      payload: { order: null, hiddenSections: [], userId: 9 },
    })

    expect(response.statusCode).toBe(200)
    expect(saveMock).toHaveBeenCalledWith(5, {
      order: null,
      hiddenSections: [],
    })
  })
})
