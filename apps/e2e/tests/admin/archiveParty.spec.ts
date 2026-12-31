import { type APIRequestContext, expect, test } from '@playwright/test'
import type { ArchivePartyPayload } from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  runAll,
  uniqueName,
} from '../../support/api'
import { createAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import {
  addGuestTeam,
  createTournament,
  playToEnd,
  seedByName,
  setTournamentStatus,
  startTournament,
} from '../../support/tournaments'

interface UserEntry {
  id: number
  username: string
}

interface BoardPostEntry {
  id: number
  title: string
}

interface TournamentEntry {
  id: number
  name: string
}

const labels = de.pages.settings.archive
const recapLabels = de.pages.recap
const boardPath = '/general/board'
const archivePath = '/admin/parties/archive'

// An archive empties the party of the whole environment, the data of every test that runs next to this one included.
// So the tests run the dialog and the recap for real and only stop the archive request itself, which answers with the
// id a party would get.
const archivedId = 987654

let base: string
let adminRequest: APIRequestContext

test.beforeEach(async () => {
  base = uniqueName('archive')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await runAll(
    () =>
      removeLeftovers<BoardPostEntry>(
        adminRequest,
        boardPath,
        (post) => post.title.startsWith(base),
        (post) => `${boardPath}/${post.id}`,
        (body) => (body as { posts: BoardPostEntry[] }).posts,
      ),
    () =>
      removeLeftovers<TournamentEntry>(
        adminRequest,
        '/gaming/tournaments',
        (tournament) => tournament.name.startsWith(base),
        (tournament) => `/gaming/tournaments/${tournament.id}`,
      ),
    () =>
      removeLeftovers<UserEntry>(
        adminRequest,
        '/admin/users',
        (user) => user.username.startsWith(base),
        (user) => `/admin/users/${user.id}`,
      ),
    () => adminRequest.dispose(),
  )
})

// The admin lends a thing of the board to a new attendee, which the archive dialog lists as an open loan
const lendToAttendee = async (title: string, borrower: string) => {
  await createAttendee(adminRequest, borrower)
  const usersResponse = await adminRequest.get(apiUrl('/admin/users'))
  expect(usersResponse.status()).toBe(200)
  const users = (await usersResponse.json()) as UserEntry[]
  const borrowerId = users.find((user) => user.username === borrower)?.id

  const created = await adminRequest.post(apiUrl(boardPath), {
    data: { kind: 'lend', title, body: 'created by e2e' },
  })
  expect(created.status()).toBe(200)
  const boardResponse = await adminRequest.get(apiUrl(boardPath))
  const { posts } = (await boardResponse.json()) as { posts: BoardPostEntry[] }
  const postId = posts.find((post) => post.title === title)?.id

  const lent = await adminRequest.put(apiUrl(`${boardPath}/${postId}/lend`), {
    data: { borrowerUserId: borrowerId },
  })
  expect(lent.status()).toBe(200)
}

test('admin archives the party in the dialog, which lists the open loans and asks for the name of the party', async ({
  page,
}) => {
  const title = `${base}-adapter`
  const borrower = `${base}-borrower`
  const nextName = `${base}-next`
  await lendToAttendee(title, borrower)

  let archiveBody: unknown = null
  await page.route(apiUrl(archivePath), async (route) => {
    archiveBody = route.request().postDataJSON()
    // the real archive would wipe the shared environment, so the answer is made up, with nothing carried over
    await route.fulfill({
      json: {
        id: archivedId,
        carriedOver: { timetable: 0, dutyShifts: 0, dutySeries: 0 },
        leftOut: [],
      } satisfies ArchivePartyPayload,
    })
  })

  await page.goto('/admin/settings?tab=archive')
  await waitForHydration(page)
  await page
    .getByTestId('settings-archive-party')
    .getByRole('button', { name: de.pages.settings.archiveParty })
    .click()
  const dialog = page.getByTestId('archive-party-dialog')
  // the owner shows by the admin's nickname, which the environment chooses
  const loan = dialog
    .getByTestId('archive-open-loans')
    .getByRole('listitem')
    .filter({ hasText: title })
  await expect(loan).toContainText(`${title}: `)
  await expect(loan).toContainText(borrower)

  // the next party starts out with the current one's name, which is also the one to type, and with no days, since
  // the current days would be wrong for it
  const name = dialog.getByLabel(labels.nextName, { exact: true })
  const currentName = await name.inputValue()
  expect(currentName).not.toBe('')
  const submit = dialog.getByRole('button', { name: labels.submit })
  await expect(submit).toBeDisabled()
  await name.fill(nextName)
  const startField = dialog.getByLabel(labels.nextStart, { exact: true })
  const endField = dialog.getByLabel(labels.nextEnd, { exact: true })
  await expect(startField).toHaveValue('')
  await expect(endField).toHaveValue('')
  const start = '2030-04-05'
  const end = '2030-04-07'
  await startField.fill(start)
  await endField.fill(end)

  const confirmName = dialog.getByLabel(labels.confirmLabel, { exact: true })
  await confirmName.fill(`${currentName}-wrong`)
  await expect(submit).toBeDisabled()
  await confirmName.fill(currentName)

  // Whether money is open depends on what the other tests ordered, so the consent is given only when the alert asks
  // for it
  const openMoney = dialog.getByTestId('archive-open-money')
  const hasOpenMoney = await openMoney.isVisible()
  if (hasOpenMoney) {
    await expect(submit).toBeDisabled()
    await openMoney.getByLabel(labels.acceptOpenMoney).check()
  }

  // the dump goes to the disk before the archive
  const download = page.waitForEvent('download')
  await submit.click()
  expect((await download).suggestedFilename()).toMatch(
    /^lanloft-\d{4}-\d{2}-\d{2}\.sql$/,
  )
  // the dialog stays open with what the archive carried over until it is closed
  await expect(dialog.getByTestId('archive-done')).toContainText(labels.done)
  await dialog.getByRole('button', { name: de.form.close }).click()
  await expect(dialog).toBeHidden()
  expect(archiveBody).toEqual({
    name: nextName,
    start,
    end,
    acceptOpenMoney: hasOpenMoney,
  })
})

test('the recap of an archived party shows what the party had at its end', async ({
  page,
}) => {
  // a tournament played to the end, which the recap keeps with its podium
  const id = await createTournament(adminRequest, { name: base })
  await setTournamentStatus(adminRequest, id, 'registration')
  const [first, second] = ['a', 'b', 'c', 'd'].map(
    (suffix) => `${base}-${suffix}`,
  )
  for (const suffix of ['a', 'b', 'c', 'd']) {
    await addGuestTeam(adminRequest, id, `${base}-${suffix}`)
  }
  await seedByName(adminRequest, id)
  await startTournament(adminRequest, id)
  await playToEnd(adminRequest, id)

  // The live recap is what the archive would store now
  await page.goto('/general/recap')
  await waitForHydration(page)
  const liveTournament = page
    .getByTestId('recap-live')
    .getByTestId('recap-tournament')
    .filter({ hasText: base })
  // Each row names its place next to the team, so the team is only part of the text
  await expect(liveTournament.getByTestId('recap-place').first()).toContainText(
    first,
  )

  // The archived party carries the recap the backend builds, under the id of the stopped archive
  const liveResponse = await adminRequest.get(apiUrl('/general/parties/live'))
  expect(liveResponse.status()).toBe(200)
  const { recap } = (await liveResponse.json()) as { recap: unknown }
  const partyName = `${base}-party`
  await page.route(apiUrl(`/general/parties/${archivedId}`), (route) =>
    route.fulfill({
      json: {
        id: archivedId,
        name: partyName,
        start: '2026-11-20T00:00:00.000Z',
        end: '2026-11-22T00:00:00.000Z',
        createdAt: '2026-11-22T18:00:00.000Z',
        recap,
      },
    }),
  )

  await page.goto(`/general/recap/${archivedId}`)
  await waitForHydration(page)
  await expect(page.getByTestId('page-header-title')).toHaveText(partyName)
  await expect(page.getByTestId('party-days')).toHaveText(
    '20.11.2026 – 22.11.2026',
  )
  const tournament = page
    .getByTestId('party-recap')
    .getByTestId('recap-tournament')
    .filter({ hasText: base })
  const places = tournament.getByTestId('recap-place')
  await expect(places.first()).toContainText(first)
  await expect(places.first()).toContainText(
    recapLabels.place.replace('{place}', '1'),
  )
  await expect(places.nth(1)).toContainText(second)
  await expect(page.getByTestId('recap-attendees')).toBeVisible()

  await page.getByRole('link', { name: recapLabels.back }).click()
  await expect(page).toHaveURL(/\/general\/recap$/)
})
