# Round 2: Assemble Your Agent — KenSutra
**Opening 10, Sticking to the goal. Agent name: Sankalp. Drafted 25 September 2026.**
No word caps this round. The form takes one set of answers with no save, so assemble everything here first.

---

## Q1. What is the outcome your agent is accountable for?

One sentence:

> A six-week streak on one self-set goal, held by a person who has ignored every app they ever installed.

That is deliberately The Ken's own test, restated as our accountability. Not minutes logged, not sessions planned, not engagement. The streak survives to week six or the agent failed.

This is why the design is not a fine. A single miss cannot be allowed to end the streak, because a user who quits in week two never reaches week six, and week six is the only thing we are measured on. A missed session puts the stake at risk and opens a path to earn it back. Both halves are load-bearing.

---

## Q2. What is the level of autonomy? L1 to L4.

**L4**, with one deliberate exception.

The most consequential thing Sankalp does without asking anybody is move the user's money and tell another human being they failed. Both happen with no prompt, no confirmation screen and no chance to renegotiate. It plans the week, clears the obstacle before each slot, verifies whether the person showed up, decides that a miss occurred, executes the forfeit, reports to the witness, and comes back only when a rail refuses it. It is judged on one thing: did the streak survive.

**The exception, which is L2 on purpose.** Changing the goal, the stake amount or the witness always requires an explicit yes from the human, and only during the Sunday review. The agent will not accept those instructions at any other time.

This is not a safety hedge, it is the mechanism. The 5 AM person and the Sunday person are different people, and we only take instructions from the second one. An agent that let you lower your stake at the moment you wanted to lower it would be an L3 agent that never enforces anything.

---

## Q3. The states, happy flow and unhappy flow

### Happy flow

```
S0  CONTRACT      Sunday 9 PM, calm. Goal, slot times, stake amount,
                  witness named. Funds blocked. Mandate goes ACTIVE.
      │
      ▼
S1  ARMED         Silent. The agent does nothing visible all week.
      │
      ▼
S2  PRE-CLEAR     T-60 min. Removes the first obstacle: cab booked,
                  gear already at the door, route and ETA checked.
                  One message, stating what is already done.
      │
      ▼
S3  WINDOW OPEN   The slot runs. The agent sends nothing. No nudge,
                  no countdown, no motivational line.
      │
      ▼
S4  VERIFY        Window closes. Was the person at the committed
                  location, for long enough?
      │
      ▼
S5a ATTENDED      Logged. Nothing is said. Silence is the reward.
      │
      ▼
S6  REVIEW        Sunday. The only state where terms can change,
                  and where redemption terms are offered.
      │
      ▼
S7  SETTLED       Week six. One settlement. Everything held or
                  redeemed is released. Whatever is still at risk
                  goes where the user named on day one. Witness told.
```

### The redemption path

A miss does not take the money. It moves it, inside the same block, from held to at risk, and tells the witness within the hour. Nothing is debited yet.

```
MISS ──► AT RISK ──► redeem: the missed session plus one more,
  │                  inside seven days
  │                         │
  │                         ▼
  │                   BACK TO HELD
  ▼
never redeemed ──► forfeited at S7, to the destination
                   chosen on day one
```

Three rules make this a stake rather than a discount.

1. **The money leaves the user's control at T+60, not at week six.** The loss is felt in the regret window, which is the entire point. Only the settlement is deferred.
2. **The exchange rate is deliberately bad.** One miss costs two sessions. Redemption is always more expensive than showing up was.
3. **Redemption is offered on Sunday, never in the moment.** The 5 AM person cannot buy their way out. Only the calm person can take the deal, which is the same rule that governs everything else in the contract.

The forfeit never comes to us. It goes to the peer pool, the witness, or a charity the user picked while calm. An agent that earns money when you fail will eventually be built to make you fail.

### Unhappy flow

Every way this fails, and what the agent does about each.

| # | Failure | What Sankalp does |
|---|---|---|
| U1 | **The person misses the slot.** | Nothing, for sixty minutes. No alert, no guilt message, no lock. Deliberate inaction, and it is the core design choice. At T+60 the stake moves to at risk and the witness is told. The regret window is the enforcement window. Redemption terms arrive on Sunday, not now. |
| U1b | **They miss repeatedly and the at-risk pile grows.** | The agent stops adding. Once the whole stake is at risk there is nothing left to lose, and a person with nothing left to lose stops playing. It says so plainly at the Sunday review, and the only live question becomes how much can still be earned back. |
| U2 | **They try to cancel the block mid-streak.** | The hard case. Reserve Pay revocation runs through the merchant, so the agent refuses at its own layer and routes the request to the Sunday review. The rail-level fix does not exist yet and is our first capability gap. |
| U3 | **Debit fails: insufficient funds, expired mandate, bank down.** | Falls to social-only enforcement. The witness is told the stake could not be taken, which is more embarrassing than the debit. Stake is re-armed at the next Sunday, never mid-week. |
| U4 | **Bank not supported.** Reserve Pay covers ICICI and Axis savings only. | Disclosed at S0, before any promise is made. The agent degrades honestly to a peer-held pool and tells the user it is now a recorder, not an enforcer. It never pretends to hold a stake it cannot take. |
| U5 | **Verification is ambiguous.** Phone left in the room, no signal, gym inside a dead zone. | Never resolved in the moment and never resolved against the user. Held as unverified, raised once at the Sunday review, and the human's answer is accepted. Wrongly debiting an honest person kills the product faster than letting a liar through. |
| U6 | **The witness cannot be called.** Their number is not whitelisted on the voice rail. | Drops to SMS and WhatsApp, logs the social enforcement as degraded, and flags at S0 that this witness is not yet reachable by voice. Second capability gap. |
| U7 | **The witness ignores it.** Call unanswered, disposition RNR, or voicemail detected. | Retries once at a human hour, then logs it. A witness who never answers is surfaced at the Sunday review as a witness who is not working, and the user is asked to name another. |
| U8 | **The user disputes a debit.** | Frozen, not reversed. Resolved at the Sunday review. One free reversal per six-week streak, stated up front. The regret window means most disputes never arrive, which is the point of placing enforcement there. |
| U9 | **Genuine injury or illness.** | A named pause, taken at S0 as part of the contract: two skips per streak cost nothing if declared before the window opens, not after it closes. Declaring in advance is something only the calm person can do. |
| U10 | **The pre-clear fails.** Cab unavailable, delivery missed the window. | The agent voids the slot itself. If it did not remove the obstacle it promised to remove, it does not get to charge for the miss. Logged against the agent, not the user. |
| U11 | **The user stops opening the app.** | There is no app. The agent lives in WhatsApp and on the phone line, and the money is already blocked. Disengagement does not release the stake, which is the whole difference from every tracker they have abandoned. |

---

## Q4. The three rails: what exists, what has to be built

### Payments and authorisation — Pine Labs

**What already exists and we call.**

| Name | Used at | Rail | What we send it | What comes back | When it fails | What it never does |
|---|---|---|---|---|---|---|
| Create UPI Reserve Pay Subscription | S0 | Payments | validity period, blocked amount, plan description, customer reference | `order_id` | says so and stops; no promise is made to the user until the block is live | block more than the user approved |
| Create Mandate (Order Management System) | S0 | Payments | `order_id`, request type Create Mandate | challenge URL and UPI deep link; status becomes ACTIVE on approval | contract is not armed, user stays unbound and is told | arm a streak on an unapproved mandate |
| Create Presentation | S7 only | Payments | subscription reference, final forfeited amount | debit confirmation | falls to U3, social-only enforcement | debit mid-streak, or debit anything still redeemable |
| Get Subscription | S4, S6 | Payments | subscription id | live balance, utilised amount, remaining balance | agent treats remaining as zero and warns at review | assume headroom it has not read |
| P3P `POST /mpp/v1/mandate`, `GET /mpp/v1/balance` | S0, S6 | Payments | mandate request; `X-Grantex-Token` with scopes `mpp:payment:initiate`, `mpp:payment:max_txn_paise:*` | mandate status, balance | agent halts and reports | act outside the Grantex scope it was granted |

Reserve Pay is a much better fit than a standard Autopay mandate and we changed the design when we found it. Block once, debit many, up to ₹10,000, valid 90 days. A six-week streak fits inside that window with room to spare.

It also decides how redemption works. Because the funds are already blocked, a miss does not need a debit and a redemption does not need a refund. The at-risk ledger lives inside the block, and there is exactly one debit, at week six, for whatever was never earned back. We avoid the refund path entirely, which is the part of any penalty product that breaks.

**What does not exist and must be built.**

1. **A block the user cannot talk their way out of mid-term.** Reserve Pay revocation runs through the merchant, which means the 5 AM person can request a release. Every other part of our design assumes they cannot. We need a term-locked block where release before the scheduled end is either impossible or deliberately slow, measured in days rather than one phone call. Slow is enough. The defector only needs to be outlasted by sixty minutes. Without this, U2 breaks the product and the agent is back to being a tracker.

2. **Forfeit disbursement to a third party.** The single debit at week six lands with the merchant, which means we would profit when the user fails. That is a corrupt incentive and a jury will see it immediately. We need the forfeited amount to move to a destination the user chose on day one: the peer pool, the witness, or a charity they dislike. Until that exists, the agent settles into a declared pool and pays out manually, and says so at the contract.

   A second, smaller gap sits next to it. The at-risk ledger is ours, not the rail's. The user has to trust our accounting of what is held against what is forfeitable, because Get Subscription reports only utilised and remaining against the whole block. A rail-level sub-ledger inside a single block, with states the user can read, would make the redemption mechanic verifiable instead of merely promised.

3. **Coverage.** ICICI and Axis savings accounts only, and many banks permit one active SBMD per customer. Our user has one goal this month and three by December, and most of our hostel banks elsewhere. This is a reach ceiling, not a design flaw, but it decides how many people we can actually bind.

### Voice — Gnani

**What already exists and we call.** Base URL `https://api.inya.ai/platform`.

| Name | Used at | Rail | What we send it | What comes back | When it fails | What it never does |
|---|---|---|---|---|---|---|
| `POST /v1/agents/{botId}/trigger_call` | U1, U7 | Voice | `phone`, `countryCode`, `name`, `clientReferenceId` | `status`, `requestId`, `message` | HTTP 400 on a non-whitelisted number, which is exactly our witness problem | place a call the contract did not authorise |
| `POST /v1/conversations/logs` | U7, S6 | Voice | `pageNo`, `pageSize`, `filter.callStatus`, date range | `conversationId`, `botId`, start and end times | agent treats the call as unverified | infer an outcome from an empty transcript |
| `GET /v1/conversations/{conversationId}/stats` | U1, U7 | Voice | `conversationId` | `callStatus` (ANSWERED, NO ANSWER), `callDuration`, `overallCallDisposition`, `callSummary.disposition`, `utteranceAnalytics` turn by turn, `callProcessed` | falls back to telephony status alone | delay enforcement waiting for analytics |
| Voicemail detection | U7 | Voice | call config | voicemail flag | treated as not answered | count a voicemail as the witness being told |
| Dynamic variables and language switching | U1, U7 | Voice | witness name, goal, streak day, language | localised call | monolingual failure | call a parent in a language they do not speak |
| Custom HTTP action | U1 | Voice | our webhook | agent-side state update | logged in Action Logs | change money state from a voice turn alone |

Voice carries the social half of the stake. A call is answered where a notification is swiped away, and our own evidence is that notifications were swiped away for months.

**What does not exist and must be built.**

1. **Outbound calling to a witness who has not onboarded.** Outbound works only to whitelisted numbers. Our witness is a parent or a friend who never signed up for anything and never will. We need a lightweight consent capture where the witness replies once, by SMS or a single inbound call, and that reply becomes their whitelist entry with an audit trail. This is the single biggest blocker on this rail. Until it exists the agent falls back to SMS and WhatsApp, and the social stake is measurably weaker, because a message can be ignored the same way every other message was.

2. **Habit-shaped dispositions.** `overallCallDisposition` returns collections codes: PTP, RNR, AP, DSCN, promise to pay, refused, already paid. We need WENT, SKIPPED, CONTESTED, INJURED. Today we would parse `utteranceAnalytics` and infer, which turns a financial decision into a text-parsing guess.

3. **A disposition inside a guaranteed latency.** `callProcessed` is asynchronous and `callSummary.disposition` is null until the analytics pipeline finishes. Our enforcement fires at T+60 by design and cannot wait. We need a fast-path outcome, or we debit on telephony status alone and accept a worse signal.

### Logistics — Delhivery

We use this rail for something it was not built for, and that is the honest way to describe it. **Our logistics problem is not delivery. It is ground truth.** You cannot take somebody's money for missing a session without knowing they missed it, and self-report is exactly what the 5 AM person lies to.

**What already exists and we call.** From the published Maps reference: Geocoding, Reverse Geocoding, Address Validation, Address Verification, Address Standardisation, Routing, Distance Matrix, Autosuggest, Map Tiles, Tolls by origin-destination, Tolls by polyline.

| Name | Used at | Rail | What we send it | What comes back | When it fails | What it never does |
|---|---|---|---|---|---|---|
| Geocoding | S0 | Logistics | the committed location, named once while calm | coordinates | contract is not armed on a location we cannot resolve | let the user re-point the location mid-week |
| Reverse Geocoding | S4 | Logistics | device coordinates at window close | resolved address | miss is held as unverified, U5 | resolve a location the user did not commit to |
| Distance Matrix | S4 | Logistics | committed location, observed location | distance and travel time | unverified, U5 | decide a miss on distance alone |
| Routing and ETA | S2 | Logistics | origin, committed location, slot time | route and travel time | pre-clear is skipped and the slot is voided, U10 | charge for a miss it failed to pre-clear |
| B2C order creation, waybill, pickup, tracking, pincode serviceability | S2 | Logistics | pickup and delivery details, slot date | waybill, status, serviceability | pre-clear fails, U10 | deliver after the window it was meant to clear |

Parcel endpoint paths sit behind the Delhivery One developer portal login rather than the public reference, so we have named the operations rather than inventing paths for them.

**What does not exist and must be built.**

1. **Presence, not address.** Maps answers "is this a real address and how far is it". We need "was this person inside this boundary, for forty minutes, with what confidence". A dwell primitive: enter, dwell, exit, confidence score. This is the single capability the entire enforcement mechanism rests on, and no rail offers it. Until then we verify weakly and resolve every ambiguity in the user's favour, which a determined liar can exploit. We would rather be exploited than wrongly debit an honest person.

2. **Delivery into an hour, not a day.** Pre-clearing only works if the shoes are at the door before the 5 AM slot. A Tuesday delivery does not clear a Tuesday 5 AM window.

3. **Sub-pincode granularity.** Serviceability resolves to a campus, not a room. A parcel waiting at a hostel gate the person has to walk to is precisely the activation friction we exist to remove.

---

## Q5. Does the agent need a fourth rail?

**Yes. A consent and witness rail.**

Our design depends on a second human, and every rail we touch has its own consent silo. The voice rail needs the witness whitelisted. The payments rail needs a disbursement destination they agreed to. Messaging needs its own permission. Today that witness would be onboarded three separate times, by three different mechanisms, with no shared record of what they agreed to and no single way to withdraw. Most witnesses will quit at step one, and a witness who quits is a stake that silently stops existing.

**What the rail would do.** One primitive: person A nominates person B for a defined role, for a defined period, with a defined set of permissions. B consents once. Every other rail then honours that consent and can verify it. B can revoke at any time, from one place, and every rail learns immediately. It leaves an audit trail both people can see.

**Which Indian company should build it: Sahamati, extending the Account Aggregator framework.**

The AA framework already solved the hard version of this problem for financial data: granular, revocable, time-bound, auditable consent, with the consent artefact itself standardised across institutions. A commitment witness is the same primitive pointed at a person instead of a bank statement. Sahamati has the governance structure, the regulatory literacy and the participant network, and the framework was designed to generalise. Nobody else in India has built consent as infrastructure rather than as a checkbox inside their own product.

---

## Q6. How will a human interact with the agent?

**The interface is WhatsApp and the phone line. There is no app and no dashboard, and that is a finding, not a shortcut.**

Our own evidence from Round 1 is a Claude Code log reading zero sessions logged, under an elaborate pipeline built across Obsidian, Anki and Claude. Building the dashboard delivered the entire feeling of progress. Any interface we ship that can be admired instead of used will be admired instead of used.

So the agent's surface is almost entirely absent, on purpose.

**Sunday, 9 PM, WhatsApp.** The only conversation. The agent proposes the week, the user names the goal, the slots, the stake, the witness, and where a forfeit goes if it comes to that. The mandate approval opens as a UPI deep link, the user approves in their own UPI app, and the block goes live. If anything went to at risk during the week, this is where the agent states the amount and offers the redemption terms. It is a conversation, not a settings screen, because a settings screen is something you can visit at 5 AM.

**Monday to Saturday, silence.** No streak counter, no daily check-in, no progress ring. The agent has nothing to say and says nothing.

**T minus 60 minutes, one message.** Not a reminder. A statement of what has already been done for you: cab booked, gear at the door, route clear, forty minutes. Nothing is asked. There is no button.

**During the window, nothing.** The agent does not call, nudge, or lock anything. This is where every competitor fights and loses.

**T plus 60 after a miss, a phone call.** To the user first, in their language, and then to the witness. The money is already at risk by the time the phone rings. The call states what happened and what is now at stake. It does not negotiate and it does not offer the way out, because the way out is only available on Sunday.

**Week six.** One call and one message to both people. One settlement: what was held or earned back is released, what was never redeemed goes where the user sent it on day one.

The user can reach the agent any time. It will answer questions and it will refuse instructions. Anything that changes the contract gets the same reply: we will decide that on Sunday.

---

## Q7. What is the name of your agent?

**Sankalp.**

A sankalp is a vow taken deliberately, formally, at a chosen calm moment before an undertaking. It is not a wish and it is not a plan. The whole design turns on the difference between the person who makes that vow on Sunday evening and the person who wants out at 5 AM on Wednesday, and on the agent siding permanently with the first one. The word already carries that meaning for most of the country, which means the product is explained before it is described.

---

## Q8. Which Indian company has the best chance of creating an agent just like yours?

**CRED.**

CRED already runs our exact loop, pointed at a different behaviour. It verifies that a disciplined act happened, rewards it, and makes membership itself a social stake, all on top of a payment relationship it already owns. It has an audience that opted into being judged, which is the rarest ingredient here and cannot be bought. Adding "block my money against a promise I made on Sunday" is one step from what CRED does on the first of every month.

The economics also point the right way, which is where most candidates fail. In Round 1 we argued cult.fit should have built this and cannot, because its margin depends on members who pay and never show up. CRED has the opposite incentive. It makes money when you follow through.

Zerodha is the other real candidate: the payment relationship, Nudge as proof they will build a product that argues with the user, and Rainmatter to fund it. We put CRED first because the social stake is already built there, and the social stake is the half of our mechanism that no API provides.

---

## Before submitting

- The form takes one set of answers with **no save**. Paste everything in one sitting.
- Optional but we should include it: the link to the AI conversation. The Ken grades human against machine contribution and says explicitly that they encourage AI use but want the work shown. Withholding logs looks worse than showing them.
- Closes **Friday 25 September, 11:59 PM IST**.
