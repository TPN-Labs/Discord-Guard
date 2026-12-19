# Test spec - a deadline-cut timeout ends the pass

| | |
|---|---|
| Classification | Small fix (functional modification), triaged 2026-12-19 |
| Branch | `fix/ENG-00/deadline-early-timer` |
| Requirements | [AC-38](../requirements.md) (deadlines), [AC-37](../requirements.md) (follow-up pass) |
| Design | [§5.8 Late messages and deadlines](../design.md#58-late-messages-and-deadlines-amended-in-pr-review-2026-11-09) |
| Status | **Approved (Step 3)** - 2026-12-19 |

## Why

`tests/lib/antispam/guard.test.ts` > `SpamGuard - deadlines (AC-38)` > `stopsCallingDiscordOnceTheEnforcementDeadlineHasPassed`
failed on GitHub-hosted CI (run 50498763996, on TPN-Labs/Discord-Guard#47). The kick log was posted with
`Mesaje șterse: 1 din 3`, which means channel C was tried after the deadline had passed.

Root cause: `bounded()` cuts a call's timeout to what is left of the pass's deadline. It rounds down with
`Math.floor`, and Node's timers run on libuv's whole-millisecond loop clock. So a timeout cut to the deadline can
fire up to about 2 ms before the deadline as `performance.now()` measures it. `isPastDeadline()` counts the
deadline as passed only when less than 1 ms is left. A plain Node 22 loop that copies `bounded()` and
`isPastDeadline()` saw this in 8 of 2,000 timers, with up to 1.62 ms still left. When it happens, the pass moves on
to the next channel and posts the kick log, though its deadline has in effect passed.

Fix (approved design): when a call times out on a timeout that was cut to the deadline, the pass's budget is marked
expired, and `isPastDeadline()` reports true from then on. Whether the deadline has passed no longer depends on
when the timer fired.

## Scenarios

### SPEC-01: A call that times out at the deadline ends the pass, even when its timer fires early
Traces: AC-38, AC-37

**Given** an enforcement with a 50 ms deadline and a 30 ms per-call timeout, against a member who spammed in
channels A, B and C. The bulk deletes in A and B never settle. The timer for B's delete (cut to the 20 ms left of
the deadline) fires while `performance.now()` still shows 2 ms left, as a Node timer can.
**When** B's delete times out
**Then** the enforcement treats its deadline as passed:
- channel C's delete is not tried by this pass;
- the kick log is not posted to the kick-log channel, and its facts go to the bot's log with the deadline error;
- the pass reports `deleted 0/3`;
- C's message is left for the follow-up pass, which deletes it with a fresh deadline.

The test controls the clock (fake `setTimeout`, and `performance.now()` that the test can hold back), so it shows
the early-firing timer on every run and does not depend on machine load.

### SPEC-02: A call that times out on its own limit, with time left in the pass, does not end the pass
Traces: AC-38

**Given** an enforcement with a 50 ms deadline and a 20 ms per-call timeout, against a member who spammed in
channels A, B and C. The bulk delete in A never settles; B and C succeed.
**When** A's delete times out on its own 20 ms limit, with 30 ms of the pass left
**Then** the enforcement goes on: B and C are deleted, and the kick log is posted with `Mesaje șterse: 2 din 3`.

This already holds today (`treatsADeleteThatTakesTooLongAsNotDeleted`). It is listed because it is the regression
the fix could cause, if the flag were set on every timeout and not only on deadline-cut ones.

## Traceability matrix (this change)

| AC | Scenarios | Executable test |
|---|---|---|
| AC-38 | SPEC-01, SPEC-02 | `guard.test.ts` > `SpamGuard - deadlines (AC-38)` > `endsThePassWhenACallTimesOutAtTheDeadlineEvenIfItsTimerFiresEarly (SPEC-01)`; `treatsADeleteThatTakesTooLongAsNotDeleted (SPEC-02)` |
| AC-37 | SPEC-01 | as above (follow-up deletes C) |

The rest of anti-spam was specified before this repository kept `test-specs/` for it, so this matrix covers this
change only.
