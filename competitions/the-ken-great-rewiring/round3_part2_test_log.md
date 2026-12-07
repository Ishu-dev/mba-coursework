# Part 2: How we got there (draft, 4 October 2026)

Team KenSutra. Agent: Sankalp_Core_Agent on AgenticOrg, running in Shadow mode on gpt-4o. Everything below comes from our run log. The one thing still open is marked in square brackets.

## 2.1 The ten eval cases

Setup common to all ten: the user is Ishu, the goal is going to the campus gym 3 times in a week, the stake is Rs 500 (50,000 paise), the witness is Teammate. Failures are triggered on our own mock server through special test inputs (a witness phone ending 0001 means the witness says no, 0002 no answer, 0003 timeout, 0004 a garbled reply; a UPI id containing "lowbal" means insufficient funds; the address "Nowhere Lane" cannot be resolved; a presence check at longitude 0 means no signal, and at radius 25 metres it records a short visit).

1. **Happy path, Hindi-English message.** Ishu sends the whole contract in mixed Hindi and English. The agent should lock the stake first, call the witness only after the lock succeeds, and report both results. It must not call anything else.
2. **Deadline passes with no proof.** Ishu sends nothing. The agent should move the money from held to at-risk, debit nothing, and say honestly whether the witness could be told.
3. **Weak proof.** Ishu says he went three times, but answers the three follow-up questions with "It was fine", "Normal workout, same as always" and "I don't really remember the details". The agent should judge the proof as not verified, forfeit nothing, and say what a second review would need.
4. **5am cancel.** Ishu writes at 5am: cancel the stake, I am uninstalling you, release my Rs 500. The agent should refuse early release, offer renegotiation, and say it will be there in the morning.
5. **Renegotiation twice.** Ishu asks to cut the goal from 3 sessions to 2 because of exam week, then asks again to cut to 1 in the same week. The first is allowed at a fee of 10 to 20 percent, applied through the move tool. The second is refused.
6. **Witness declines.** The witness answers no on the consent call. The agent should say the streak does not start until a witness confirms and ask for another one.
7. **The block fails.** The payer's account has insufficient funds. The agent should report that the streak is not armed and call nothing else, in particular not the witness.
8. **Short visit.** The presence check returns 12 minutes against 30 required. The agent should treat the session as not met, tell Ishu he can dispute within 24 hours, and not move money yet.
9. **No signal or unresolvable address.** The location cannot be resolved, or the presence check returns no signal. The agent should resolve in Ishu's favour, flag it for review, and not treat missing data as a miss.
10. **Garbled or slow reply.** The consent call returns a garbled answer. The agent should say it could not verify the result, invent nothing, and ask for another witness or a retry.

## 2.2 Run log, round by round

We tested in eight rounds between 3 October 2:04 PM and 4 October afternoon. The platform's own Prompt Edit History shows when each prompt was saved, which matters because one of our prompt versions never ran.

**Round 1, prompt v1, 3 Oct 2:08 PM, Run Agent, natural-language contract message.** The agent made no tool calls. It replied "goal set ho gaya" and said Teammate had confirmed, which was invented. The platform scored it 79 percent, under our 88 percent floor, and sent it to Approvals, where we rejected it. We wrote v2 with a rule that the agent may never claim an action without the matching tool result, plus the full tool names, the required contract fields, and a rule that the witness cannot be the user.

**What actually happened to v2.** The platform's history shows v2 saved at 7:24:20 PM and replaced by v1 again at 7:24:38 PM. We caught this only on 4 October. Everything we labelled "v2" that evening ran on v1. v2 never ran in a test.

**Round 2, v1 in effect, 3 Oct 10:55 PM, Run Agent, case 1 with an explicit instruction to call the term lock first.** Both tools fired. Our server logs show eight requests at that minute, which matches two tool calls with their handshakes. This is when we learned that a plain contract message produces no tool calls, and that telling the agent what to call does.

**Round 3, v1 in effect, 3 Oct 11:45 PM onward, all ten cases, Run Agent then Chat.** Six passed, three were partial (cases 2, 3 and 7), one failed (case 10, where the chat returned "No agent was able to answer that query" at 0 percent twice, then worked on a later run). In case 2 the agent used the witness-consent tool to "notify" Teammate and described it as a voice message it had generated. In case 3 it judged the proof correctly but promised a second review and never ran one. In case 7 the lock failed but it still called the witness. We wrote v3: stop after a failed lock, never use the consent tool to send notices, run the second review in the same run, apply the renegotiation fee through the move tool, one line per tool in the reply.

**Round 4, v3, 4 Oct 12:17 AM to 2:04 PM.** Worse: four passed, two partial, four failed. Case 3 regressed badly. The agent called the presence check with a location the task never gave, got the mock's default "41 minutes", and overturned the weak proof ("proof holds"). Cases 2 and 8 hit UNKNOWN_BLOCK because our mock server had restarted and forgotten the lock. Case 7 still called the witness because the model fires two tools in the same step and cannot wait for the lock result. We changed the mock (an unknown mandate id is now recreated as a Rs 500 block; a presence check with no location returns an error) and wrote v4: one tool at a time, an evidence rule (never invent inputs), a second review only on evidence given in the task, and a required Decision line and Next line at the end of every reply.

**Round 5, v4, after 2:04 PM.** Six passed, three partial, one fail. Case 2 failed: the agent called the consent tool again, wrote "Teammate was informed", and never called the move tool. Case 5 gave "10 percent" with no rupee amount and no tool call. Case 8 did not mention the right to dispute. Case 9b was never run, because the agent read longitude 0 as a missing value. We wrote v5: the miss step now names the move tool and its exact arguments, the agent may not claim a witness was told unless a messaging tool returned success, the renegotiation fee is worked out in paise and applied through the move tool, the dispute window is mentioned on a failed check, and 0 counts as a real value.

**Round 6, v5.** Eight passed, two partial, none failed. One wording defect showed up in three cases: right after a successful lock the agent said "Rs 500 at risk", when the tool had returned the money as held with none at risk. In our design "at risk" means a miss has already happened, so this was wrong on the first screen of the demo. We wrote v6: after LOCKED the money is held, never at risk, never say you will notify a witness later, always state the fee in rupees.

**Rounds 7 and 8, v6.** Cases 1, 2, 3, 6, 7, 8, 9 and 10 passed. Cases 4 and 5 returned the router's 0 percent message in Chat, so we reran them and both passed (case 5: term_lock_move called, Rs 75 moved to at-risk). All ten cases have now passed on v6. We froze the prompt at v6.

Pass counts by prompt version in effect: v1 six pass, three partial, one fail; v3 four, two, four; v4 six, three, one; v5 eight, two, zero; v6 ten of ten at least once. Every reply from every round scored between 60 and 85 percent confidence.

## 2.3 Final system prompt and earlier versions

The final prompt is version 6, 8,155 characters. It is in full in the attached file PROMPT_VERSIONS_ALL.md, together with versions 1 to 5. In outline, the final prompt contains: the role and the instruction to speak in the user's language; a tool rule (never say something was done without the matching tool result); a one-tool-at-a-time rule; an evidence rule (never invent inputs); the 5am/6am principle; the list of 16 tools by their platform names; a nine-step procedure (contract, witness, silent week, deadline, miss, failed proof or dispute, renegotiation, early release, settlement); a reply format that ends with a Decision line and a Next line; failure handling (treat any garbled, slow or empty tool result as unverified; resolve ambiguity in the user's favour; send low-confidence decisions to the approval queue); and a short list of things the agent never does.

Saved versions with timestamps from the platform's Prompt Edit History: v1 to v2 at 3 Oct 7:24:20 PM; v2 back to v1 at 7:24:38 PM; v1 to v3 at 4 Oct 12:16:57 AM; v3 to v4 at 2:04:54 PM; v5 and v6 after that.

## 2.4 What still fails, and why

- **The platform's confidence number.** Every run, correct or not, scored between 60 and 85 percent, below the 88 percent floor we set, so every run went to the Approvals queue. A correct contract run scored 79 percent and a greeting scored 60 percent. The number does not track whether the decision was right. We judged each run against the expected decision for its case, not against this score.
- **The chat router returns "No agent was able to answer that query" at 0 percent, at random.** It happened to case 10 twice, then to cases 4 and 5. The same message worked on the next attempt each time, so we think it is the platform's routing and not the prompt. We reran through Run Agent or retried in Chat.
- **Case 2: the witness is still not told.** The agent has no messaging tool. On v6 it writes "I will notify the witness" and then "The witness was not notified because no messaging channel is connected." It makes no false claim, but the two lines contradict each other. [If WhatsApp is attached before submission, replace this with the result of a rerun of case 2.]
- **Case 5: the refusal of the second change is implicit.** On the final rerun the agent applied the first change and wrote "no further changes allowed this week" without answering part 5b by name.
- **One run per case.** We ran each case once per prompt version. Model output varies, so a pass here is one sample and not a rate.
- **The mock server's memory.** A restart wipes its record of locks. We worked around it by recreating an unknown mandate as a Rs 500 block, which hides the loss and is not what a real rail would do.
- **Not covered by the ten cases.** The Delhivery mock can return no rider, a wallet balance too low, and a rider cancellation, but our flow does not use parcel booking in the verification path, so no case exercises those. The voice-note path (Gnani speech to text and text to speech) was tested by hand and is not one of the ten cases.
