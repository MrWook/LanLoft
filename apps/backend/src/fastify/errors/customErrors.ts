import type { HttpError } from '@fastify/sensible'
import type { LooseObject } from '../../types'

export enum ErrorCodes {
  authenticationNeeded = 'authenticationNeeded',
  accessDenied = 'accessDenied',
  notFound = 'notFound',
  serverError = 'serverError',
  paramsInvalid = 'paramsInvalid',
  userBlocked = 'userBlocked',
  userDisabled = 'userDisabled',
  pollAlreadyVoted = 'pollAlreadyVoted',
  pollExpired = 'pollExpired',
  pollMultiSelectLocked = 'pollMultiSelectLocked',
  gameDoesNotExists = 'gameDoesNotExists',
  loginInvalid = 'loginInvalid',
  passwordChangeInvalid = 'passwordChangeInvalid',
  passwordToWeak = 'passwordToWeak',
  passwordChangeRequired = 'passwordChangeRequired',
  currentPasswordInvalid = 'currentPasswordInvalid',
  passwordUnchanged = 'passwordUnchanged',
  superUserDelete = 'superUserDelete',
  superUserChange = 'superUserChange',
  routeConfigNotFound = 'routeConfigNotFound',
  userNotFound = 'userNotFound',
  fileAlreadyExists = 'fileAlreadyExists',
  gamesNotMergeable = 'gamesNotMergeable',
  markupAlreadyExists = 'markupAlreadyExists',
  markupChanged = 'markupChanged',
  faqAnswerInvalid = 'faqAnswerInvalid',
  gameInformationAlreadyExists = 'gameInformationAlreadyExists',
  gameInformationNameInvalid = 'gameInformationNameInvalid',
  gameInformationChanged = 'gameInformationChanged',
  tournamentNotOpen = 'tournamentNotOpen',
  tournamentNotRunning = 'tournamentNotRunning',
  tournamentFull = 'tournamentFull',
  tournamentTeamFull = 'tournamentTeamFull',
  tournamentAlreadySignedUp = 'tournamentAlreadySignedUp',
  tournamentNotSignedUp = 'tournamentNotSignedUp',
  tournamentTeamNameTaken = 'tournamentTeamNameTaken',
  tournamentTeamIncomplete = 'tournamentTeamIncomplete',
  tournamentNotParticipant = 'tournamentNotParticipant',
  tournamentOwnReport = 'tournamentOwnReport',
  tournamentMatchNotReady = 'tournamentMatchNotReady',
  tournamentResultInvalid = 'tournamentResultInvalid',
  tournamentResultLocked = 'tournamentResultLocked',
  tournamentWithdrawUnsupported = 'tournamentWithdrawUnsupported',
  tournamentNotEnoughTeams = 'tournamentNotEnoughTeams',
  tournamentNotEnoughTeamsForGroups = 'tournamentNotEnoughTeamsForGroups',
  tournamentSettingsInvalid = 'tournamentSettingsInvalid',
  tournamentSettingsLocked = 'tournamentSettingsLocked',
  tournamentLimitBelowSignUps = 'tournamentLimitBelowSignUps',
  tournamentMatchChanged = 'tournamentMatchChanged',
  tournamentChanged = 'tournamentChanged',
  tournamentTemplateNameTaken = 'tournamentTemplateNameTaken',
  tournamentTemplateNotFound = 'tournamentTemplateNotFound',
  permissionGroupAlreadyExists = 'permissionGroupAlreadyExists',
  permissionGroupInUse = 'permissionGroupInUse',
  permissionGroupProtected = 'permissionGroupProtected',
  permissionGroupChanged = 'permissionGroupChanged',
  announcementRecipientNotFound = 'announcementRecipientNotFound',
  feedbackEmpty = 'feedbackEmpty',
  announcementTakeoverTargeted = 'announcementTakeoverTargeted',
  scheduledAnnouncementNoEnd = 'scheduledAnnouncementNoEnd',
  scheduledAnnouncementMoved = 'scheduledAnnouncementMoved',
  scheduledAnnouncementTooLate = 'scheduledAnnouncementTooLate',
  seatingSeatTaken = 'seatingSeatTaken',
  seatingOccupantChanged = 'seatingOccupantChanged',
  seatingSeatNotActive = 'seatingSeatNotActive',
  seatingLayoutInvalid = 'seatingLayoutInvalid',
  seatingOccupiedSeatRemoved = 'seatingOccupiedSeatRemoved',
  seatingPlanActive = 'seatingPlanActive',
  seatingPlanChanged = 'seatingPlanChanged',
  gameSearchNotOpen = 'gameSearchNotOpen',
  gameSearchFull = 'gameSearchFull',
  gameSearchNotCreator = 'gameSearchNotCreator',
  gameSearchCreatorCannotLeave = 'gameSearchCreatorCannotLeave',
  gameSearchStatusInvalid = 'gameSearchStatusInvalid',
  gameSearchAlreadyCreated = 'gameSearchAlreadyCreated',
  settingsTimeZoneInvalid = 'settingsTimeZoneInvalid',
  settingsQuietHoursInvalid = 'settingsQuietHoursInvalid',
  settingsPartyDatesInvalid = 'settingsPartyDatesInvalid',
  shopOpeningHoursOverlap = 'shopOpeningHoursOverlap',
  shopClosed = 'shopClosed',
  shopReopensInPast = 'shopReopensInPast',
  settingsHomeSectionsInvalid = 'settingsHomeSectionsInvalid',
  settingsAnnouncementsRoomInvalid = 'settingsAnnouncementsRoomInvalid',
  orderItemUnavailable = 'orderItemUnavailable',
  orderOutOfStock = 'orderOutOfStock',
  orderPriceChanged = 'orderPriceChanged',
  discountNotFound = 'discountNotFound',
  discountInvalid = 'discountInvalid',
  orderStockTooHigh = 'orderStockTooHigh',
  orderLineTooLarge = 'orderLineTooLarge',
  orderBundleContentTooLarge = 'orderBundleContentTooLarge',
  orderPaymentMethodUnavailable = 'orderPaymentMethodUnavailable',
  orderNotCancelable = 'orderNotCancelable',
  orderStatusInvalid = 'orderStatusInvalid',
  orderItemInBundle = 'orderItemInBundle',
  orderItemStockChanged = 'orderItemStockChanged',
  orderPaymentMethodInUse = 'orderPaymentMethodInUse',
  orderImageType = 'orderImageType',
  sponsorLogoType = 'sponsorLogoType',
  sponsorOrderMismatch = 'sponsorOrderMismatch',
  ruleOrderMismatch = 'ruleOrderMismatch',
  launcherSettingDuplicateKey = 'launcherSettingDuplicateKey',
  launcherSettingBaseKeyMissing = 'launcherSettingBaseKeyMissing',
  launcherSettingsChanged = 'launcherSettingsChanged',
  orderBalanceInsufficient = 'orderBalanceInsufficient',
  orderCardInvalid = 'orderCardInvalid',
  orderCardTaken = 'orderCardTaken',
  orderCardUnknown = 'orderCardUnknown',
  orderPaidByBalance = 'orderPaidByBalance',
  userHasBalance = 'userHasBalance',
  userHasFoodRunShare = 'userHasFoodRunShare',
  userHasChargedOrder = 'userHasChargedOrder',
  userHasLentPost = 'userHasLentPost',
  accountHasBalance = 'accountHasBalance',
  accountHasFoodRunShare = 'accountHasFoodRunShare',
  accountHasChargedOrder = 'accountHasChargedOrder',
  accountHasLentPost = 'accountHasLentPost',
  tooManyRequests = 'tooManyRequests',
  usernameTaken = 'usernameTaken',
  nicknameTaken = 'nicknameTaken',
  registrationClosed = 'registrationClosed',
  downloadNameTaken = 'downloadNameTaken',
  downloadSourceInvalid = 'downloadSourceInvalid',
  downloadCategoryOrderMismatch = 'downloadCategoryOrderMismatch',
  downloadCategoryInvalid = 'downloadCategoryInvalid',
  downloadGameInvalid = 'downloadGameInvalid',
  downloadAgentFileMissing = 'downloadAgentFileMissing',
  permissionNotHeld = 'permissionNotHeld',
  boardLendInvalid = 'boardLendInvalid',
  boardLoanActive = 'boardLoanActive',
  boardNotLent = 'boardNotLent',
  dutyShiftInvalid = 'dutyShiftInvalid',
  dutyShiftNotHeld = 'dutyShiftNotHeld',
  dutyShiftTaken = 'dutyShiftTaken',
  dutyShiftHolderChanged = 'dutyShiftHolderChanged',
  dutyAvailabilityInvalid = 'dutyAvailabilityInvalid',
  dutySeriesInvalid = 'dutySeriesInvalid',
  timetableEntryInvalid = 'timetableEntryInvalid',
  timetableEntryChanged = 'timetableEntryChanged',
  helpDeskTooManyOpen = 'helpDeskTooManyOpen',
  chatReactionLimit = 'chatReactionLimit',
  chatFeatureGroup = 'chatFeatureGroup',
  chatPinLimit = 'chatPinLimit',
  chatRoomReadOnly = 'chatRoomReadOnly',
  helpDeskTicketTaken = 'helpDeskTicketTaken',
  helpDeskTicketClosed = 'helpDeskTicketClosed',
  helpDeskNotClaimed = 'helpDeskNotClaimed',
  helpDeskImageTooLarge = 'helpDeskImageTooLarge',
  helpDeskOff = 'helpDeskOff',
  helpDeskPasswordRequestsFull = 'helpDeskPasswordRequestsFull',
  passwordResetForbidden = 'passwordResetForbidden',
  passwordResetInvalid = 'passwordResetInvalid',
  helpDeskReplyOrderMismatch = 'helpDeskReplyOrderMismatch',
  partyJustArchived = 'partyJustArchived',
  partyOpenMoney = 'partyOpenMoney',
  backupInvalid = 'backupInvalid',
  backupTooNew = 'backupTooNew',
  restoreRunning = 'restoreRunning',
  backupRunning = 'backupRunning',
  restoreIncomplete = 'restoreIncomplete',
  storageFull = 'storageFull',
  foodRunNotOpen = 'foodRunNotOpen',
  foodRunStatusInvalid = 'foodRunStatusInvalid',
  foodRunMenuItemInUse = 'foodRunMenuItemInUse',
  foodRunMenuItemUnknown = 'foodRunMenuItemUnknown',
  foodRunMenuFull = 'foodRunMenuFull',
  foodRunDeadlinePast = 'foodRunDeadlinePast',
  foodRunEmpty = 'foodRunEmpty',
  foodRunChanged = 'foodRunChanged',
  foodRunPaidByBalance = 'foodRunPaidByBalance',
  foodRunShareChanged = 'foodRunShareChanged',
  foodRunSharePaid = 'foodRunSharePaid',
  restaurantNameTaken = 'restaurantNameTaken',
  restaurantChanged = 'restaurantChanged',
  restaurantMenuEmpty = 'restaurantMenuEmpty',
  restaurantUnknown = 'restaurantUnknown',
  foodRunRestaurantLinked = 'foodRunRestaurantLinked',
  foodRunRestaurantMissing = 'foodRunRestaurantMissing',
  playerAlreadyLinked = 'playerAlreadyLinked',
  simulationUnavailable = 'simulationUnavailable',
  simulationRunning = 'simulationRunning',
  simulationSuspended = 'simulationSuspended',
  userChanged = 'userChanged',
  userNotPending = 'userNotPending',
  permissionGroupNotFound = 'permissionGroupNotFound',
  viewAsGroupInvalid = 'viewAsGroupInvalid',
  gameServerNotFound = 'gameServerNotFound',
  agentTokenInvalid = 'agentTokenInvalid',
  doNotDisturbInPast = 'doNotDisturbInPast',
  screenPanelNotFound = 'screenPanelNotFound',
  screenPanelWindowInvalid = 'screenPanelWindowInvalid',
  screenPanelUnknownInSetting = 'screenPanelUnknownInSetting',
  screenPanelImageType = 'screenPanelImageType',
  webhookUrlNotHttps = 'webhookUrlNotHttps',
  webhookUrlNotPublic = 'webhookUrlNotPublic',
  webhookUrlCredentials = 'webhookUrlCredentials',
  webhookNotFound = 'webhookNotFound',
}

interface ErrorDefinition {
  message: string
  httpCode?: number
}

// Typed by ErrorCodes, so a new code without a definition does not compile
export const errors: Record<ErrorCodes, ErrorDefinition> = {
  [ErrorCodes.authenticationNeeded]: {
    message: 'To access this route you need to be authenticated',
    httpCode: 401,
  },
  [ErrorCodes.accessDenied]: {
    message: 'Your are not allowed to use this route',
    httpCode: 403,
  },
  [ErrorCodes.notFound]: {
    message: 'Page not found',
    httpCode: 404,
  },
  [ErrorCodes.serverError]: {
    message: 'The server encountered an error',
    httpCode: 500,
  },
  [ErrorCodes.paramsInvalid]: {
    message: 'Your parameters are invalid',
  },
  [ErrorCodes.userBlocked]: {
    message: 'The user is blocked',
  },
  [ErrorCodes.userDisabled]: {
    message: 'The user is disabled',
  },
  [ErrorCodes.pollAlreadyVoted]: {
    message: 'The user has already voted',
  },
  [ErrorCodes.pollExpired]: {
    message: 'The poll is closed',
  },
  [ErrorCodes.pollMultiSelectLocked]: {
    message:
      'The poll has votes already, it can no longer switch between single and multiple choice',
  },
  [ErrorCodes.gameDoesNotExists]: {
    message: 'The game does not exists',
  },
  [ErrorCodes.loginInvalid]: {
    message: 'Username or password wrong',
  },
  [ErrorCodes.passwordChangeInvalid]: {
    message: 'Wrong password',
  },
  [ErrorCodes.passwordToWeak]: {
    message: 'Password is to weak',
  },
  [ErrorCodes.passwordChangeRequired]: {
    message: 'Choose a new password first',
    httpCode: 403,
  },
  [ErrorCodes.currentPasswordInvalid]: {
    message: 'The current password is wrong',
  },
  [ErrorCodes.passwordUnchanged]: {
    message: 'The new password has to differ from the current one',
  },
  [ErrorCodes.superUserDelete]: {
    message: 'Cannot delete superuser',
  },
  [ErrorCodes.superUserChange]: {
    message: 'Cannot change specific superuser data',
  },
  [ErrorCodes.routeConfigNotFound]: {
    message: 'The route config was not found.',
  },
  [ErrorCodes.userNotFound]: {
    message: 'The user could not be found',
  },
  [ErrorCodes.fileAlreadyExists]: {
    message: 'The file already exists',
  },
  [ErrorCodes.gamesNotMergeable]: {
    message:
      'Games can only be merged if one has only a gamedig id and the other has only an eti id',
  },
  [ErrorCodes.markupAlreadyExists]: {
    message: 'Markup content with this name and language already exists',
  },
  // The text changed since the editor loaded it, e.g. by a question the help desk appended
  [ErrorCodes.markupChanged]: {
    message: 'The markup content changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.faqAnswerInvalid]: {
    message:
      'An FAQ answer may not contain a heading of level 1 or 2 or an unclosed code block',
  },
  [ErrorCodes.gameInformationAlreadyExists]: {
    message: 'Game information with this name and language already exists',
  },
  [ErrorCodes.gameInformationNameInvalid]: {
    message:
      'The name of the game needs a Latin letter or a digit for the address of its page',
  },
  // The content changed since the editor loaded it, by another editor's save
  [ErrorCodes.gameInformationChanged]: {
    message: 'The game information changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.tournamentNotOpen]: {
    message: 'The tournament is not open for sign-ups',
  },
  [ErrorCodes.tournamentNotRunning]: {
    message: 'The tournament is not running',
  },
  [ErrorCodes.tournamentFull]: {
    message: 'The tournament is full',
  },
  [ErrorCodes.tournamentTeamFull]: {
    message: 'The team is full',
  },
  [ErrorCodes.tournamentAlreadySignedUp]: {
    message: 'The user is already signed up for this tournament',
  },
  [ErrorCodes.tournamentNotSignedUp]: {
    message: 'The user is not signed up for this tournament',
  },
  [ErrorCodes.tournamentTeamNameTaken]: {
    message: 'A team with this name already exists in the tournament',
  },
  [ErrorCodes.tournamentTeamIncomplete]: {
    message: 'The team does not have enough members',
  },
  [ErrorCodes.tournamentNotParticipant]: {
    message: 'The user does not take part in this match',
  },
  [ErrorCodes.tournamentOwnReport]: {
    message: 'A team cannot confirm its own result',
  },
  [ErrorCodes.tournamentMatchNotReady]: {
    message: 'The match is not ready to be played',
  },
  [ErrorCodes.tournamentResultInvalid]: {
    message: 'The result is not valid for this match',
  },
  [ErrorCodes.tournamentResultLocked]: {
    message:
      'The result can no longer be changed, the next match has been played',
  },
  // Only a team of a running Swiss round drops out: the other modes, and the top cut, have no rounds left to lose
  [ErrorCodes.tournamentWithdrawUnsupported]: {
    message: 'This team can not drop out of the tournament',
  },
  [ErrorCodes.tournamentNotEnoughTeams]: {
    message: 'The tournament does not have enough teams to start',
  },
  [ErrorCodes.tournamentNotEnoughTeamsForGroups]: {
    message: 'Every group needs at least one more team than advance from it',
  },
  [ErrorCodes.tournamentSettingsInvalid]: {
    message: 'The settings are not valid for this tournament mode',
  },
  [ErrorCodes.tournamentSettingsLocked]: {
    message:
      'The settings can no longer be changed once the tournament has started',
  },
  [ErrorCodes.tournamentLimitBelowSignUps]: {
    message:
      'More teams have signed up, or a team has more members, than the limits allow',
  },
  [ErrorCodes.tournamentMatchChanged]: {
    message: 'The match has changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.tournamentChanged]: {
    message: 'The tournament has changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.tournamentTemplateNameTaken]: {
    message: 'A tournament template with this name already exists',
    httpCode: 409,
  },
  [ErrorCodes.tournamentTemplateNotFound]: {
    message: 'The tournament template does not exist',
    httpCode: 404,
  },
  [ErrorCodes.permissionGroupAlreadyExists]: {
    message: 'A permission group with this name already exists',
  },
  [ErrorCodes.permissionGroupInUse]: {
    message: 'The permission group still has users',
  },
  [ErrorCodes.permissionGroupProtected]: {
    message:
      'A predefined permission group keeps its name, and the groups of the attendees and the admins cannot be deleted.',
  },
  [ErrorCodes.permissionGroupChanged]: {
    message: 'The permission group has changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.announcementRecipientNotFound]: {
    message: 'One of the recipients of the announcement does not exist',
  },
  [ErrorCodes.feedbackEmpty]: {
    message: 'A feedback needs a text or at least one rating',
  },
  [ErrorCodes.announcementTakeoverTargeted]: {
    message: 'Only a public announcement can take over the big screen',
  },
  [ErrorCodes.scheduledAnnouncementNoEnd]: {
    message: 'A repeating announcement needs an end or the dates of the party',
    httpCode: 422,
  },
  // a repeating entry that was sent (and moved on) or edited since the list showed it
  [ErrorCodes.scheduledAnnouncementMoved]: {
    message: 'The announcement went out or got another time meanwhile',
    httpCode: 409,
  },
  // a one-off entry the scheduler would skip as too late instead of sending it
  [ErrorCodes.scheduledAnnouncementTooLate]: {
    message: 'The time of the announcement lies too far in the past',
    httpCode: 422,
  },
  [ErrorCodes.seatingSeatTaken]: {
    message: 'The seat is already taken',
  },
  [ErrorCodes.seatingOccupantChanged]: {
    message: 'Someone else sits on the seat by now',
    httpCode: 409,
  },
  [ErrorCodes.seatingSeatNotActive]: {
    message: 'The seat is not on the active seating plan',
  },
  [ErrorCodes.seatingLayoutInvalid]: {
    message: "The seating plan's layout is invalid",
  },
  [ErrorCodes.seatingOccupiedSeatRemoved]: {
    message: 'Someone sits on a seat the layout removes',
  },
  [ErrorCodes.seatingPlanChanged]: {
    message: 'The seating plan has changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.seatingPlanActive]: {
    message:
      'The active seating plan cannot be removed, activate another one first',
  },
  [ErrorCodes.gameSearchNotOpen]: {
    message: 'The game search is not open',
  },
  [ErrorCodes.gameSearchFull]: {
    message: 'The game search is full',
  },
  [ErrorCodes.gameSearchNotCreator]: {
    message: 'Only the creator can change the game search',
  },
  [ErrorCodes.gameSearchCreatorCannotLeave]: {
    message: "The creator can't leave the game search",
  },
  [ErrorCodes.gameSearchStatusInvalid]: {
    message: "The game search can't change to this status",
  },
  [ErrorCodes.gameSearchAlreadyCreated]: {
    message: 'The user already has an open game search',
  },
  [ErrorCodes.settingsTimeZoneInvalid]: {
    message: 'The time zone is unknown',
  },
  [ErrorCodes.settingsQuietHoursInvalid]: {
    message: 'The default night needs both times or none',
  },
  [ErrorCodes.settingsPartyDatesInvalid]: {
    message: 'The party starts after it ends',
  },
  [ErrorCodes.shopOpeningHoursOverlap]: {
    message: 'The opening hours of the shop overlap',
  },
  [ErrorCodes.shopClosed]: {
    message: 'The shop is closed',
    httpCode: 409,
  },
  [ErrorCodes.shopReopensInPast]: {
    message: 'The shop would reopen in the past',
  },
  [ErrorCodes.settingsHomeSectionsInvalid]: {
    message: 'The default order needs every home section exactly once',
  },
  [ErrorCodes.settingsAnnouncementsRoomInvalid]: {
    message: 'The announcement room must be a read-only chat room',
  },
  [ErrorCodes.orderItemUnavailable]: {
    message: "An item or bundle of the order isn't available",
  },
  [ErrorCodes.orderOutOfStock]: {
    message: 'Not enough in stock',
  },
  [ErrorCodes.orderPriceChanged]: {
    message: 'A price of the order changed since it was shown',
    httpCode: 409,
  },
  [ErrorCodes.discountNotFound]: {
    message: 'Discount not found',
    httpCode: 404,
  },
  [ErrorCodes.discountInvalid]: {
    message:
      'The discount needs an end after its start, a percentage of 1 to 100 and a daily window with both ends or none',
  },
  [ErrorCodes.orderStockTooHigh]: {
    message: 'The stock would exceed its maximum',
    httpCode: 409,
  },
  [ErrorCodes.orderLineTooLarge]: {
    message: 'An item or bundle is ordered more often than one line allows',
  },
  [ErrorCodes.orderBundleContentTooLarge]: {
    message:
      'A bundle holds an item more often than one line allows, counting every content of the item',
  },
  [ErrorCodes.orderPaymentMethodUnavailable]: {
    message: "The payment method isn't available",
  },
  [ErrorCodes.orderNotCancelable]: {
    message: "The order can't be canceled anymore",
  },
  [ErrorCodes.orderStatusInvalid]: {
    message: "The order can't change to this status",
  },
  [ErrorCodes.orderItemInBundle]: {
    message: 'The item is part of a bundle',
  },
  [ErrorCodes.orderItemStockChanged]: {
    message: 'The stock of the item changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.orderPaymentMethodInUse]: {
    message: 'Orders use the payment method',
  },
  [ErrorCodes.orderImageType]: {
    message: 'The image must be a PNG, JPEG or WebP file',
  },
  [ErrorCodes.sponsorLogoType]: {
    message: 'The logo must be a PNG, JPEG or WebP file',
  },
  [ErrorCodes.sponsorOrderMismatch]: {
    message: 'The order must list every sponsor exactly once',
  },
  [ErrorCodes.ruleOrderMismatch]: {
    message: 'The order must list every rule of the language exactly once',
  },
  [ErrorCodes.launcherSettingDuplicateKey]: {
    message: 'A key of the launcher settings must be used only once',
  },
  [ErrorCodes.launcherSettingBaseKeyMissing]: {
    message: 'The launcher settings must keep every base key',
  },
  [ErrorCodes.launcherSettingsChanged]: {
    message: 'The launcher settings have changed since they were loaded',
    httpCode: 409,
  },
  [ErrorCodes.orderBalanceInsufficient]: {
    message: "The balance isn't enough",
  },
  [ErrorCodes.orderCardInvalid]: {
    message: 'The card id is invalid',
  },
  [ErrorCodes.orderCardTaken]: {
    message: 'The card belongs to another user',
  },
  [ErrorCodes.orderCardUnknown]: {
    message: "The card isn't linked to a user",
  },
  [ErrorCodes.orderPaidByBalance]: {
    message: 'The order was paid from the balance',
  },
  [ErrorCodes.userHasBalance]: {
    message: 'The user still has a balance',
  },
  [ErrorCodes.userHasFoodRunShare]: {
    message:
      "The user still takes part in a food run that isn't delivered yet or owes a cash share",
  },
  [ErrorCodes.userHasChargedOrder]: {
    message:
      'An open order of the user is paid from the balance. Hand it out or cancel it first.',
  },
  [ErrorCodes.userHasLentPost]: {
    message: 'A board post of the user is still lent out',
  },
  [ErrorCodes.accountHasBalance]: {
    message: "Your balance isn't 0 yet. Ask the orga to pay it out.",
  },
  [ErrorCodes.accountHasFoodRunShare]: {
    message:
      "You still take part in a food run that isn't delivered yet or owe a cash share. Settle it with the host first.",
  },
  [ErrorCodes.accountHasChargedOrder]: {
    message:
      'An open order of yours is paid from the balance. Pick it up or cancel it first.',
  },
  [ErrorCodes.accountHasLentPost]: {
    message:
      'One of your board posts is still lent out. Get the item back first.',
  },
  [ErrorCodes.tooManyRequests]: {
    message: 'Too many requests, try again later',
    httpCode: 429,
  },
  [ErrorCodes.usernameTaken]: {
    message: 'The username is taken',
  },
  [ErrorCodes.nicknameTaken]: {
    message: 'The nickname is taken',
  },
  [ErrorCodes.registrationClosed]: {
    message: 'Signing up is turned off',
    httpCode: 403,
  },
  [ErrorCodes.downloadNameTaken]: {
    message: 'A download with this name exists',
  },
  [ErrorCodes.downloadSourceInvalid]: {
    message:
      'A download needs either a file or a valid link, a size and a checksum must be valid too',
  },
  [ErrorCodes.downloadCategoryOrderMismatch]: {
    message: 'The order must list every download category exactly once',
    httpCode: 409,
  },
  [ErrorCodes.downloadCategoryInvalid]: {
    message: 'The download category does not exist',
  },
  [ErrorCodes.downloadGameInvalid]: {
    message: 'The game of the download does not exist',
  },
  [ErrorCodes.downloadAgentFileMissing]: {
    message: 'The download agent does not report this file',
  },
  [ErrorCodes.boardLendInvalid]: {
    message:
      'Only an open lend post has a borrower, and the borrower is not the owner',
  },
  [ErrorCodes.boardLoanActive]: {
    message:
      'The thing is lent out, it has to be marked as returned before the post is resolved, changes its kind, is lent again or is removed',
  },
  [ErrorCodes.boardNotLent]: {
    message: 'The thing is not lent out, so it cannot be marked as returned',
  },
  [ErrorCodes.dutyShiftInvalid]: {
    message: 'A duty shift must end after it starts',
  },
  // A conflict with the state of the shift, which a reload of the rota shows
  [ErrorCodes.dutyShiftNotHeld]: {
    message: 'Only the holder can offer an upcoming shift',
    httpCode: 409,
  },
  [ErrorCodes.dutyShiftTaken]: {
    message: 'The shift was taken or has started',
    httpCode: 409,
  },
  [ErrorCodes.dutyShiftHolderChanged]: {
    message: 'The shift changed hands since the form was opened',
    httpCode: 409,
  },
  [ErrorCodes.dutyAvailabilityInvalid]: {
    message:
      'The availability ranges must be sorted, not overlap, start and end on the half hour with the end after the start, and lie inside the party',
  },
  [ErrorCodes.dutySeriesInvalid]: {
    message:
      'A series needs at least one and at most 100 shifts, the last start not before the first, and the last shift must end inside the party',
  },
  [ErrorCodes.timetableEntryInvalid]: {
    message: 'A timetable entry must end after it starts',
  },
  [ErrorCodes.timetableEntryChanged]: {
    message: 'The timetable entry changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.chatReactionLimit]: {
    message: 'A chat message has too many different reactions already',
    httpCode: 409,
  },
  [ErrorCodes.chatPinLimit]: {
    message: 'This conversation has too many pinned messages already',
    httpCode: 409,
  },
  [ErrorCodes.chatRoomReadOnly]: {
    message: 'Only moderators write into this read-only chat room',
    httpCode: 403,
  },
  [ErrorCodes.chatFeatureGroup]: {
    message:
      'The members of this chat group follow its team or search, so only leaving it is possible',
    httpCode: 403,
  },
  [ErrorCodes.helpDeskTooManyOpen]: {
    message: 'There are already too many help desk tickets open',
  },
  [ErrorCodes.helpDeskTicketTaken]: {
    message: 'Another orga member already takes care of this help desk ticket',
  },
  [ErrorCodes.helpDeskTicketClosed]: {
    message: 'The help desk ticket is already closed',
  },
  [ErrorCodes.helpDeskReplyOrderMismatch]: {
    message:
      'The order must list every saved answer of the language exactly once',
    httpCode: 409,
  },
  [ErrorCodes.helpDeskNotClaimed]: {
    message: 'Nobody holds the help desk ticket',
  },
  [ErrorCodes.helpDeskImageTooLarge]: {
    message: 'The picture of a help desk ticket may be 8 MiB at most',
    httpCode: 413,
  },
  [ErrorCodes.helpDeskOff]: {
    message: 'The help desk is switched off',
    httpCode: 404,
  },
  [ErrorCodes.helpDeskPasswordRequestsFull]: {
    message:
      'The help desk has too many open password requests, come to the help desk in person',
    httpCode: 503,
  },
  [ErrorCodes.passwordResetForbidden]: {
    message:
      'The account holds permissions that your own group does not hold, so its password stays',
    httpCode: 403,
  },
  [ErrorCodes.passwordResetInvalid]: {
    message:
      'Only the orga member who holds an open forgotten-password request with a found account resets the password',
    httpCode: 409,
  },
  [ErrorCodes.partyJustArchived]: {
    message: 'A party was archived less than a minute ago',
  },
  [ErrorCodes.partyOpenMoney]: {
    message:
      'Balances or unpaid orders are still open, the archive would delete them',
  },
  [ErrorCodes.backupInvalid]: {
    message: 'The file is no usable LanLoft backup',
  },
  [ErrorCodes.backupTooNew]: {
    message: 'The backup was made by a newer LanLoft than the running one',
  },
  // A restore is under way, which the server's restart ends: refuses a second restore and every other write
  [ErrorCodes.restoreRunning]: {
    message: 'A backup is being restored',
    httpCode: 409,
  },
  // A backup or a database export, of this server or of the command line, is reading the database and the uploads,
  // which a restore would replace underneath it
  [ErrorCodes.backupRunning]: {
    message: 'A backup is being created',
    httpCode: 409,
  },
  // The restore stopped after it dropped the tables; the server restarts, and the same file restored again repairs it
  [ErrorCodes.restoreIncomplete]: {
    message:
      'The restore stopped halfway, restore the same backup again once the server is back',
    httpCode: 500,
  },
  // 507 Insufficient Storage: the upload or backup would leave less than the reserve free on the disk
  [ErrorCodes.storageFull]: {
    message: 'There is not enough free storage space for this',
    httpCode: 507,
  },
  // A conflict with the run's state, which a reload of the page shows
  [ErrorCodes.foodRunNotOpen]: {
    message: "The food run doesn't take orders anymore",
    httpCode: 409,
  },
  [ErrorCodes.foodRunStatusInvalid]: {
    message: "The food run can't change to this status",
  },
  [ErrorCodes.foodRunMenuItemInUse]: {
    message: 'Participants ordered the menu item',
  },
  [ErrorCodes.foodRunMenuItemUnknown]: {
    message: "The menu item isn't part of the food run",
  },
  [ErrorCodes.foodRunMenuFull]: {
    message: 'The menu of the food run is full',
    httpCode: 409,
  },
  [ErrorCodes.foodRunDeadlinePast]: {
    message: 'The deadline is in the past',
  },
  [ErrorCodes.foodRunEmpty]: {
    message: 'Nobody ordered anything yet',
  },
  [ErrorCodes.foodRunChanged]: {
    message: 'The participants kept changing, try again',
  },
  [ErrorCodes.foodRunPaidByBalance]: {
    message: 'The share was paid from the balance',
  },
  [ErrorCodes.foodRunShareChanged]: {
    message: 'The payment or the share changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.foodRunSharePaid]: {
    message: 'The share is marked paid, so its dishes and payment stay',
    httpCode: 409,
  },
  [ErrorCodes.restaurantNameTaken]: {
    message: 'Another restaurant already has this name',
    httpCode: 409,
  },
  [ErrorCodes.restaurantChanged]: {
    message: 'The restaurant changed since it was loaded',
    httpCode: 409,
  },
  [ErrorCodes.restaurantMenuEmpty]: {
    message: 'A restaurant needs at least one dish on its menu',
  },
  [ErrorCodes.restaurantUnknown]: {
    message: "The restaurant doesn't exist anymore",
  },
  [ErrorCodes.foodRunRestaurantLinked]: {
    message: 'The food run already belongs to a restaurant',
    httpCode: 409,
  },
  [ErrorCodes.foodRunRestaurantMissing]: {
    message: "The food run's restaurant doesn't exist anymore",
  },
  [ErrorCodes.permissionNotHeld]: {
    message:
      "Only the permissions of the requester's own group can be handed out",
    httpCode: 403,
  },
  // Another user claimed the player first, which a reload of the page shows
  [ErrorCodes.playerAlreadyLinked]: {
    message: 'The player is already linked to a user',
    httpCode: 409,
  },
  [ErrorCodes.simulationUnavailable]: {
    message: 'The party simulation is switched off in the settings table',
    httpCode: 403,
  },
  [ErrorCodes.simulationRunning]: {
    message: 'The party simulation is already running',
    httpCode: 409,
  },
  // The archive holds the simulation until it committed, a start after it works again
  [ErrorCodes.simulationSuspended]: {
    message: 'The party simulation cannot start while a party is archived',
    httpCode: 409,
  },
  // Another edit changed the status, the group or the flags since the form was loaded
  [ErrorCodes.userChanged]: {
    message: 'The user changed since the form was opened',
    httpCode: 409,
  },
  // Rejecting a sign-up that another admin approved (or blocked) meanwhile
  [ErrorCodes.userNotPending]: {
    message: 'The user no longer waits for an approval',
    httpCode: 409,
  },
  // Removed between loading the form and saving it
  [ErrorCodes.permissionGroupNotFound]: {
    message: 'The permission group could not be found',
    httpCode: 404,
  },
  // The admin group shows nothing the admin has not, so a view of it is refused
  [ErrorCodes.viewAsGroupInvalid]: {
    message: 'The app cannot be viewed as this permission group',
    httpCode: 400,
  },
  [ErrorCodes.gameServerNotFound]: {
    message: 'The game server could not be found',
    httpCode: 404,
  },
  [ErrorCodes.agentTokenInvalid]: {
    message: 'The token of the poll agent is missing or wrong',
    httpCode: 401,
  },
  [ErrorCodes.doNotDisturbInPast]: {
    message: 'Do not disturb cannot end in the past',
    httpCode: 400,
  },
  [ErrorCodes.screenPanelNotFound]: {
    message: 'The panel does not exist',
    httpCode: 404,
  },
  [ErrorCodes.screenPanelWindowInvalid]: {
    message: 'The panel cannot stop showing before it starts',
    httpCode: 400,
  },
  [ErrorCodes.screenPanelUnknownInSetting]: {
    message: 'The big screen names a panel that does not exist',
    httpCode: 400,
  },
  [ErrorCodes.screenPanelImageType]: {
    message: 'The image must be a PNG, JPEG or WebP file',
    httpCode: 400,
  },
  [ErrorCodes.webhookUrlNotHttps]: {
    message: 'The webhook URL must start with https://',
    httpCode: 400,
  },
  [ErrorCodes.webhookUrlNotPublic]: {
    message: 'The webhook URL resolves to an address in a private network',
    httpCode: 400,
  },
  [ErrorCodes.webhookUrlCredentials]: {
    message: 'The webhook URL must not hold a user name or password',
    httpCode: 400,
  },
  [ErrorCodes.webhookNotFound]: {
    message: 'The webhook does not exist',
    httpCode: 404,
  },
}

export interface CustomErrorExtraData extends LooseObject {
  data?: LooseObject
  origin?: string
}

export type CustomError = (extraData?: CustomErrorExtraData) => HttpError

export type CustomErrors = Record<ErrorCodes, CustomError>
