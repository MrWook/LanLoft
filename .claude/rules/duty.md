---
paths:
  - "**/duty/**"
  - "**/*{d,D}uty*"
---

# Duty roster

The duty roster lets attendees swap shifts (`routes/general/duty/offer.route.ts`, `take.route.ts`): the holder of a shift that has not started offers it (`dutyOffer`, sets `dutyShifts.offeredAt`; the first update that finds no offer yet decides that it is news and pushes, a repeated offer pushes nothing) or withdraws the offer (`dutyWithdraw`), and another user takes an offered or unassigned shift (`dutyTake`) with a single conditional `UPDATE`, so no read decides who wins. The offer and the take lock the row first (`SELECT … FOR UPDATE` in a transaction): the offer's two updates then see no withdraw in between, and the take returns the holder it replaced, whom the pushes name, not the holder of the read before it. The three are attendee permissions, granted to every group that holds `dutyList`. An offer pushes `DUTY_SHIFT_OFFERED` (area `DUTY`) to every active user but the holder; a take pushes `DUTY_SHIFT_TAKEN` to the previous holder and `DUTY_SHIFT_TAKEN_ORGA` to the active users of `orga` and `admin` except the taker and the previous holder, or `DUTY_SHIFT_CLAIMED` to those users alone when the shift was unassigned. A withdraw sends no push, and an admin edit through `dutyEdit` that changes the user of a shift clears its offer. The edit's body carries `expectedUserId`, the holder the dialog loaded; `DutyShiftsRepository.update` compares it under the row lock and the route refuses with `dutyShiftHolderChanged` (409) when the shift changed hands meanwhile, so an edit never undoes a take unseen. The dialog then closes and the roster reloads. The simulation's `dutySwap` action offers and takes the shifts of the `duty` action.
