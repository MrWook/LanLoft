import useApiCall from '~/composables/utils/useApiCall'
import usePermissions from '~/composables/usePermissions'
import type { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import type { ListTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'
import type { CurrentTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import type {
  CreateTournamentBodySchema,
  CreateTournamentPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/createTournament.schema'
import type {
  EditTournamentBodySchema,
  EditTournamentPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/editTournament.schema'
import type {
  TournamentTemplate,
  TournamentTemplateBodySchema,
} from '@repo/shared/src/api/gaming/tournaments/templates.schema'
import type { TournamentStatusBodySchema } from '@repo/shared/src/api/gaming/tournaments/tournamentStatus.schema'
import type {
  AdminAddMemberBodySchema,
  AdminAddTeamBodySchema,
  AdminEditTeamBodySchema,
  CreatedTeamPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import type {
  AnswerResultBodySchema,
  MatchServerBodySchema,
  ReportResultBodySchema,
  SetResultBodySchema,
} from '@repo/shared/src/api/gaming/tournaments/matches.schema'

type EmptyPayload = typeof emptyResponseTypebox

export default function useTournaments() {
  const apiBasePath = '/gaming/tournaments'
  const messagePath = 'pages.tournaments.messages'

  const apiList = async () => {
    return await useApiCall<ListTournamentsPayloadSchema>(apiBasePath, {})
  }

  const apiCurrent = async () => {
    return await useApiCall<CurrentTournamentsPayloadSchema>(
      `${apiBasePath}/current`,
      {},
    )
  }

  // The page of a tournament shows itself that the tournament does not exist, so it leaves out that toast and tells the
  // page through onNotFound. Any other failure still toasts.
  const apiDetails = async (id: number, onNotFound?: () => void) => {
    if (!onNotFound) {
      return await useApiCall<TournamentDetails>(`${apiBasePath}/${id}`, {})
    }
    return await useApiCall<TournamentDetails>(
      `${apiBasePath}/${id}`,
      {},
      undefined,
      (code) => {
        if (code !== 'notFound') {
          return false
        }
        onNotFound()
        return true
      },
    )
  }

  const apiCreate = async (body: CreateTournamentBodySchema) => {
    return await useApiCall<CreateTournamentPayloadSchema>(apiBasePath, {
      method: 'post',
      body,
    })
  }

  // The server refuses the edit once another one changed the tournament since the form was filled, the toast says so
  // and the dialog closes, so the details reload
  const apiUpdate = async (
    id: number,
    body: EditTournamentBodySchema,
  ): Promise<'saved' | 'failed' | 'tournamentChanged'> => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isTournamentChanged: false }
    const result = await useApiCall<EditTournamentPayloadSchema>(
      `${apiBasePath}/${id}`,
      { method: 'put', body },
      undefined,
      (code) => {
        refusal.isTournamentChanged = code === 'tournamentChanged'
        return false
      },
    )
    if (result) {
      return 'saved'
    }
    return refusal.isTournamentChanged ? 'tournamentChanged' : 'failed'
  }

  const apiTemplateList = async () => {
    return await useApiCall<TournamentTemplate[]>(
      `${apiBasePath}/templates`,
      {},
    )
  }

  // A name that another template has stays in the dialog, which shows the error under the field and asks for another
  // one, so there is no toast as well.
  const sendTemplate = async (
    url: string,
    method: 'post' | 'put',
    body: TournamentTemplateBodySchema,
  ): Promise<'saved' | 'failed' | 'nameTaken'> => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isNameTaken: false }
    const result = await useApiCall<CreateTournamentPayloadSchema>(
      url,
      { method, body },
      undefined,
      (code) => {
        refusal.isNameTaken = code === 'tournamentTemplateNameTaken'
        return refusal.isNameTaken
      },
    )
    if (result) {
      return 'saved'
    }
    return refusal.isNameTaken ? 'nameTaken' : 'failed'
  }

  const apiTemplateCreate = async (body: TournamentTemplateBodySchema) => {
    return await sendTemplate(`${apiBasePath}/templates`, 'post', body)
  }

  const apiTemplateEdit = async (
    id: number,
    body: TournamentTemplateBodySchema,
  ) => {
    return await sendTemplate(`${apiBasePath}/templates/${id}`, 'put', body)
  }

  const apiTemplateRemove = async (id: number) => {
    return await useApiCall<true>(`${apiBasePath}/templates/${id}`, {
      method: 'delete',
    })
  }

  const apiDelete = async (id: number) => {
    return await useApiCall<EmptyPayload>(`${apiBasePath}/${id}`, {
      method: 'delete',
    })
  }

  // From here on every action has its own success text (a team joined, a result reported), the generic ones only talk
  // about adding, editing and deleting. The admin's team and member routes are exactly that and keep the generic ones.
  const apiSetStatus = async (
    id: number,
    status: TournamentStatusBodySchema['status'],
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/status`,
      { method: 'put', body: { status } },
      `${messagePath}.setStatus`,
    )
  }

  const apiStart = async (id: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/start`,
      { method: 'post' },
      `${messagePath}.start`,
    )
  }

  const apiReset = async (id: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/reset`,
      { method: 'post' },
      `${messagePath}.reset`,
    )
  }

  // A tournament of single players signs up without a team name, the player's name is the team's
  const apiSignUp = async (id: number, name?: string) => {
    return await useApiCall<CreatedTeamPayloadSchema>(
      `${apiBasePath}/${id}/teams`,
      { method: 'post', body: name === undefined ? {} : { name } },
      `${messagePath}.signUp`,
    )
  }

  const apiJoinTeam = async (id: number, teamId: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/teams/${teamId}/join`,
      { method: 'post' },
      `${messagePath}.joinTeam`,
    )
  }

  const apiLeave = async (id: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/leave`,
      { method: 'post' },
      `${messagePath}.leave`,
    )
  }

  const apiCheckIn = async (id: number, checkedIn: boolean) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/check-in`,
      { method: 'put', body: { checkedIn } },
      `${messagePath}.checkIn`,
    )
  }

  const apiRenameTeam = async (id: number, teamId: number, name: string) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/teams/${teamId}`,
      { method: 'put', body: { name } },
      `${messagePath}.renameTeam`,
    )
  }

  const apiKickMember = async (
    id: number,
    teamId: number,
    memberId: number,
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/teams/${teamId}/members/${memberId}`,
      { method: 'delete' },
      `${messagePath}.kickMember`,
    )
  }

  const apiAdminAddTeam = async (id: number, body: AdminAddTeamBodySchema) => {
    return await useApiCall<CreatedTeamPayloadSchema>(
      `${apiBasePath}/${id}/admin/teams`,
      { method: 'post', body },
    )
  }

  const apiAdminEditTeam = async (
    id: number,
    teamId: number,
    body: AdminEditTeamBodySchema,
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/teams/${teamId}`,
      { method: 'put', body },
    )
  }

  const apiAdminRemoveTeam = async (id: number, teamId: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/teams/${teamId}`,
      { method: 'delete' },
    )
  }

  // A team of a running Swiss tournament drops out: it is drawn no more, and its results so far stay
  const apiWithdrawTeam = async (id: number, teamId: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/teams/${teamId}/withdraw`,
      { method: 'post' },
      `${messagePath}.withdrawTeam`,
    )
  }

  const apiAdminAddMember = async (
    id: number,
    teamId: number,
    body: AdminAddMemberBodySchema,
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/teams/${teamId}/members`,
      { method: 'post', body },
    )
  }

  const apiAdminRemoveMember = async (id: number, memberId: number) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/members/${memberId}`,
      { method: 'delete' },
    )
  }

  // The teams in the order of their seeds
  const apiSetSeeds = async (id: number, teamIds: number[]) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/admin/seeds`,
      { method: 'put', body: { teamIds } },
      `${messagePath}.setSeeds`,
    )
  }

  const apiReport = async (
    id: number,
    matchId: number,
    teams: ReportResultBodySchema['teams'],
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/matches/${matchId}/report`,
      { method: 'post', body: { teams } },
      `${messagePath}.report`,
    )
  }

  // An answer or result refused because the match changed since the dialog showed it (the other team reported again,
  // an admin settled it) says so, so the dialog can close and the page show the current state.
  const answerMatch = async (
    url: string,
    options: { method: 'post' | 'put'; body: object },
    message: string,
  ): Promise<'saved' | 'failed' | 'matchChanged'> => {
    // TypeScript doesn't see the callback set a let and would keep it narrowed to false, so the flag sits in an object
    const refusal = { isMatchChanged: false }
    const result = await useApiCall<EmptyPayload>(
      url,
      options,
      message,
      (code) => {
        refusal.isMatchChanged = code === 'tournamentMatchChanged'
        return false
      },
    )
    if (result) {
      return 'saved'
    }
    return refusal.isMatchChanged ? 'matchChanged' : 'failed'
  }

  const apiConfirm = async (
    id: number,
    matchId: number,
    loaded: AnswerResultBodySchema['loaded'],
  ) => {
    return await answerMatch(
      `${apiBasePath}/${id}/matches/${matchId}/confirm`,
      { method: 'post', body: { loaded } },
      `${messagePath}.confirm`,
    )
  }

  const apiDispute = async (
    id: number,
    matchId: number,
    loaded: AnswerResultBodySchema['loaded'],
  ) => {
    return await answerMatch(
      `${apiBasePath}/${id}/matches/${matchId}/dispute`,
      { method: 'post', body: { loaded } },
      `${messagePath}.dispute`,
    )
  }

  const apiSetResult = async (
    id: number,
    matchId: number,
    teams: SetResultBodySchema['teams'],
    loaded: SetResultBodySchema['loaded'],
  ) => {
    return await answerMatch(
      `${apiBasePath}/${id}/matches/${matchId}/result`,
      { method: 'put', body: { teams, loaded } },
      `${messagePath}.setResult`,
    )
  }

  // null takes the match off its server
  const apiSetServer = async (
    id: number,
    matchId: number,
    gameServerId: MatchServerBodySchema['gameServerId'],
  ) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/matches/${matchId}/server`,
      { method: 'put', body: { gameServerId } },
      `${messagePath}.setServer`,
    )
  }

  // null takes the mark off, the stream shows the running match then
  const apiSetStreamMatch = async (id: number, matchId: number | null) => {
    return await useApiCall<EmptyPayload>(
      `${apiBasePath}/${id}/stream-match`,
      { method: 'put', body: { matchId } },
      `${messagePath}.streamMatch`,
    )
  }

  // Every button follows the permission of its own route
  const $permissions = usePermissions()
  const isAllowedToAdd = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentCreate')
  })
  const isAllowedToEdit = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentEdit')
  })
  const isAllowedToDelete = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentDelete')
  })
  const isAllowedToChangeStatus = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentStatus')
  })
  const isAllowedToStart = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentStart')
  })
  const isAllowedToReset = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentReset')
  })
  const isAllowedToManageTeams = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamAdd')
  })
  const isAllowedToSetResult = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentSetResult')
  })
  const isAllowedToSetServer = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentMatchServer')
  })
  const isAllowedToSetStreamMatch = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentStreamMatch')
  })
  const isAllowedToSignUp = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentJoin')
  })
  const isAllowedToJoinTeam = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamJoin')
  })
  const isAllowedToLeave = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentLeave')
  })
  const isAllowedToCheckIn = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentCheckIn')
  })
  const isAllowedToReport = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentUpdateWinner')
  })
  const isAllowedToConfirm = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentConfirmResult')
  })
  const isAllowedToDispute = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentDisputeResult')
  })
  const isAllowedToRenameTeam = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamRename')
  })
  const isAllowedToKick = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamKick')
  })
  const isAllowedToRemoveTeam = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamRemove')
  })
  const isAllowedToWithdraw = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamWithdraw')
  })
  const isAllowedToAddMember = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentMemberAdd')
  })
  const isAllowedToRemoveMember = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentMemberRemove')
  })
  const isAllowedToEditSeeds = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentSeedsEdit')
  })
  const isAllowedToEditTeam = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTeamEdit')
  })
  const isAllowedToListTemplates = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTemplateList')
  })
  const isAllowedToCreateTemplate = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTemplateCreate')
  })
  const isAllowedToEditTemplate = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTemplateEdit')
  })
  const isAllowedToRemoveTemplate = computed(() => {
    return $permissions.checkPermissionByRouteName('tournamentTemplateRemove')
  })

  return {
    apiList,
    apiCurrent,
    apiDetails,
    apiCreate,
    apiUpdate,
    apiTemplateList,
    apiTemplateCreate,
    apiTemplateEdit,
    apiTemplateRemove,
    apiDelete,
    apiSetStatus,
    apiStart,
    apiReset,
    apiSignUp,
    apiJoinTeam,
    apiLeave,
    apiCheckIn,
    apiRenameTeam,
    apiKickMember,
    apiAdminAddTeam,
    apiAdminEditTeam,
    apiAdminRemoveTeam,
    apiWithdrawTeam,
    apiAdminAddMember,
    apiAdminRemoveMember,
    apiSetSeeds,
    apiReport,
    apiConfirm,
    apiDispute,
    apiSetResult,
    apiSetServer,
    apiSetStreamMatch,
    isAllowedToAdd,
    isAllowedToEdit,
    isAllowedToDelete,
    isAllowedToChangeStatus,
    isAllowedToStart,
    isAllowedToReset,
    isAllowedToManageTeams,
    isAllowedToSetResult,
    isAllowedToSetServer,
    isAllowedToSetStreamMatch,
    isAllowedToSignUp,
    isAllowedToJoinTeam,
    isAllowedToLeave,
    isAllowedToCheckIn,
    isAllowedToReport,
    isAllowedToConfirm,
    isAllowedToDispute,
    isAllowedToRenameTeam,
    isAllowedToKick,
    isAllowedToRemoveTeam,
    isAllowedToWithdraw,
    isAllowedToAddMember,
    isAllowedToRemoveMember,
    isAllowedToEditSeeds,
    isAllowedToEditTeam,
    isAllowedToListTemplates,
    isAllowedToCreateTemplate,
    isAllowedToEditTemplate,
    isAllowedToRemoveTemplate,
  }
}
