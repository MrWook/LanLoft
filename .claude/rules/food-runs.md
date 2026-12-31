---
paths:
  - "**/*{f,F}ood{r,R}un*"
  - "**/*food-runs/**"
  - "**/*foodRuns/**"
  - "apps/backend/tests/visual/seedExampleData.ts"
---

# Food runs

- An attendee with `foodRunsHost` starts a run with a menu and a deadline; attendees with `foodRunsJoin` add their lines and pay from the balance or in cash (`pages/general/food-runs/`, menu 39, `useFoodRuns`). Whoever may manage a run is its host, a super user or a holder of `foodRunsManage` (`routes/general/food-runs/helper/canManageFoodRun.ts`). The routes publish `LiveUpdateTopic.FOOD_RUNS`, and the status route `ORDERS` as well, since send and cancel change balances.
- The money lives in `repository/FoodRuns.ts` and `services/foodRuns/foodRunMoney.ts`. Send books a `FOOD_RUN_PAYMENT` from each balance payer and one `FOOD_RUN_CREDIT` of their sum to the host. The host's own lines are never booked, and a balance payer the balance does not cover, every payer of a run without host, and every cash payer pay cash; whoever manages the run marks those paid. So the host is offered no payment choice for their own lines and gets no "pay cash" push. Cancel books a `FOOD_RUN_REFUND` against every net change the run made, the participants first and then the host's credit taken back, without a balance check. The host's balance can therefore go below 0 after a cancel, which the balance totals count apart as `debt` and the archive refuses as open money like an outstanding balance.
- Lock order: every booking transaction first locks the users it books for and the actor, in ascending id, through `BalanceRepository.lockUsers`, and only then the run (`lockRun`, `for update`). The users are read without a lock, so the work checks under the run's lock that nobody it books for was left out, and otherwise rolls back and starts over (`UnlockedUsers`, up to `MAX_ATTEMPTS`). `setOwnLines` locks the user and then the run in the same order. A new booking path keeps that order, or it can deadlock against send and cancel.
- A paid mark (`paidAt`) holds for the share it was given for: `setOwnLines` keeps it only while the payment and the quantity of every dish stay the same (a changed note keeps it), and `edit` clears it for whoever ordered a dish whose price changed and returns those users, whom the route notifies (`FOOD_RUN_REPRICED`, not the actor). Otherwise a cash share marked paid would survive a switch to balance and be charged again at send.
- The four tables `foodRuns`, `foodRunMenuItems`, `foodRunParticipants` and `foodRunLines` belong to one party and are wiped with it (`wipeParty.ts`).
- Audit log: send and cancel record the status `from → to`, every booking with the balance `from → to` and, for a send, the user ids who pay cash (`FoodRunRepository.send` and `cancel` return them). `loadManagedRun` marks a manager who is not the host (`foodRunsManage` or a super user) as `staff` with the run as target on every route that uses it (status, edit, paid), since these routes belong to the attendees and the staff view would otherwise miss them. A person's own charges stay in `balanceTransactions`, so searching the log for their user id as the target does not find them.
