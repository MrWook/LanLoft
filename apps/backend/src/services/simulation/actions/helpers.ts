import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import UsersRepository from '../../../db/repository/Users'
import type { UsersTable } from '../../../db/schema/users'
import type { SimulationRequest } from '../SimulationClient'
import type { SimRole, SimUser } from '../simulatedUsers'
import type { ActionContext, ActionResult } from './types'

// A simulated user as the database holds them right now
export interface LiveUser extends SimUser {
  nickname: string | null
  checkedInAt: Date | null
}

export const pick = <T>(random: () => number, items: T[]): T | undefined =>
  items.length ? items[Math.floor(random() * items.length)] : undefined

export const randomInt = (random: () => number, min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1))

export const shuffle = <T>(random: () => number, items: T[]): T[] => {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    ;[result[index], result[other]] = [result[other], result[index]]
  }
  return result
}

// An admin may delete, block or edit a simulated user while the simulation runs, so every action reads them again
// instead of trusting the list of the start. A user who must change the password can't act either.
export const liveUsers = async (
  context: ActionContext,
  role?: SimRole,
): Promise<LiveUser[]> => {
  const rows = await new UsersRepository(context.fastify.db).findAll()
  const byId = new Map<number, UsersTable>(rows.map((row) => [row.id, row]))
  return context.users.flatMap((user) => {
    const row = byId.get(user.id)
    if (
      (role !== undefined && user.role !== role) ||
      row?.status !== UserStatus.ACTIVE ||
      row.mustChangePassword
    ) {
      return []
    }
    return [{ ...user, nickname: row.nickname, checkedInAt: row.checkedInAt }]
  })
}

// The attendees who arrived, as only they take part in what goes on at the party
export const presentAttendees = async (context: ActionContext) => {
  const attendees = await liveUsers(context, 'attendee')
  return attendees.filter((user) => user.checkedInAt !== null)
}

export const staffUser = async (context: ActionContext, role: SimRole) => {
  const staff = await liveUsers(context, role)
  return staff.at(0)
}

export const isSuccess = (statusCode: number) =>
  statusCode >= 200 && statusCode < 300

// A 401 means the user was deleted or blocked between the read and the request, which is a skip and no failure
export const toResult = (statusCode: number): ActionResult => {
  if (isSuccess(statusCode)) {
    return 'done'
  }
  return statusCode === 401 ? 'skipped' : { statusCode }
}

export const send = async (
  context: ActionContext,
  user: SimUser,
  request: SimulationRequest,
): Promise<ActionResult> => {
  const response = await context.client.request(user, request)
  return toResult(response.statusCode)
}

// A read the action needs before it can decide, the result stands in for the data when the read failed. The caller
// names the type of the data, which the response schema of the route already checked.
export const read = async (
  context: ActionContext,
  user: SimUser,
  url: string,
  query?: Record<string, string>,
): Promise<{ data: unknown } | { result: ActionResult }> => {
  const response = await context.client.request(user, {
    method: 'GET',
    url,
    query,
  })
  if (!isSuccess(response.statusCode)) {
    return { result: toResult(response.statusCode) }
  }
  return { data: response.json }
}

export const simUserIds = (context: ActionContext) =>
  new Set(context.users.map((user) => user.id))
