# UX review of the signed-in product

December 2026. Covers `/app`, the owner and partner portals, and the visit feedback page.

**Goal.** Can an agent (1) triage new leads, (2) prepare for a call and log it, (3) book a visit and (4) move a deal forward, without help and without mistakes?

**Method.** One reviewer walked every screen with those four tasks in a test agency with 10 leads, and judged them against standard usability heuristics and WCAG 2.2 AA. Evidence is screenshots at 1440 and 390 px and scripted clicks. After the fixes, screens were checked again between 360 and 1440 px in English, Hindi and Tamil, light and dark (a sample of combinations, not every one), with an automated accessibility scan (axe) in English at 1440 px.

**Limits.** No live users were available. This is one expert judgement, not user research: it finds likely problems but cannot say how often they happen. Calls, WhatsApp, email and AI replies were not exercised, because no provider is connected in the test setup. No screen reader was used.

## Findings

**Critical: wrong data or harm to a customer**

| Screen | What happened | Fix | Status |
|---|---|---|---|
| Lead form | "Next follow-up" was filled in UTC. Each save moved it by the time-zone offset (5 h 30 min in India) | Shown and saved in local time | Fixed, tested |
| Lead actions | Call and WhatsApp stayed active for "Do not contact" customers | Disabled, with the reason shown | Fixed, tested |
| Settings, property | Saving with an empty logo, brochure or tour link gave a server error | Validation corrected; form sends "no value" | Fixed, tested |

**High: blocks or slows a core task**

| Screen | What happened | Fix | Status |
|---|---|---|---|
| Dashboard | Setup and totals came before today's work | Follow-ups, uncontacted leads and today's visits come first | Fixed |
| Lead | No way to record a call and its result | "Log a call" with result, notes and next follow-up | Fixed, see Open 1 |
| Lead | Five equal buttons, "AI call" as the main one, deals below a long form | Call, WhatsApp, Book visit; the rest under More; form last | Fixed |
| Pipeline | Stage could only be changed by dragging on desktop | Stage menu on each card | Fixed, tested |
| Visits | A visit whose time had passed moved to "Past" as "Scheduled", with no way to record the result | "What happened at these visits?" group with actions | Fixed |
| Visits | The list loaded the oldest 300, so a busy agency would lose upcoming visits | Loads the newest 300 | Fixed, not load-tested |
| Deals | Stage could be changed only deep inside the lead | Stage menu in the deals table | Fixed, tested |
| All | Codes such as `walkin` and `no_show`; many English-only screens | Readable labels in three languages | Fixed, see Open 2 |
| Dialogs | Browser pop-ups; no dialog role, focus handling or Escape key | One shared dialog with all three | Fixed, tested |
| Visit feedback | Said "Thank you" even when sending failed | Shows the error | Fixed |

**Moderate: confusion or extra work**

| Screen | What happened | Fix | Status |
|---|---|---|---|
| Leads | No filter for source, not contacted or overdue | Filters added | Fixed |
| Leads, calls, deals | Tables scrolled sideways on phones | One row per item | Fixed |
| Settings, automations | Crowded tabs; one very long page with Save at the bottom | Vertical sections; five shorter pages | Fixed |
| Settings, automations | Empty required fields returned only "Invalid input" | The browser points to the field first | Fixed |
| Automations | Delays in raw minutes | Number plus minutes, hours or days | Fixed |
| Team, webhooks | Deactivate and delete happened at once | Confirmation that says what will change | Fixed |
| All | Mixed dates, dashes for empty values, empty lists with no next step | One format, words, a button to the next step | Fixed |

**Low: polish and trust.** Decorative icons, tinted tiles, coloured card edges, typed arrows, rainbow badges and large corners were removed. The partner portal's claim that commissions are "never disputed" now says only that each registration is saved with its date and time.

## Open

1. **Logging a call does not update "Last contact".** It is saved as a note, and only calls and messages sent by the product set that date, so the lead can still read "Not contacted yet". The notes API needs to accept a call result. This affects tasks 1 and 2, so fix it first.
2. **Some stored text stays in English:** sample tasks (which also contain typed arrows), some timeline entries and win-chance reasons.
3. **The guide panel covers content** at the bottom right of tablets and small laptops until it is closed.
4. **Insights tables still scroll sideways** inside their card on phones.
5. **Long lists stop without saying so:** 300 visits, tasks and deals; 1,000 pipeline cards.

## Next: test with five real agents

Recruit five working agents: at least two who mostly use a phone and two who work in Hindi or Tamil. Give each 45 minutes on their own device with a test agency. Read the task aloud, then stay quiet. The pass marks are starting points.

| Task | Watch for | Works if |
|---|---|---|
| "It is 9 am. Who do you contact first, and why?" | Dashboard or leads list; whether the score means anything | 4 of 5 name a sensible lead within a minute |
| "Call this customer, then record what they said." | Finding "Log a call" | 4 of 5 without help |
| "They want to see the flat on Saturday at 11." | Finding Book visit; trust in the message the customer gets | 5 of 5, correct time |
| "They paid the token. Update the deal." | Lead stage confused with deal stage | 4 of 5 without help |

Ask each agent to explain "score", "win chance" and "stage" in their own words. If two or more cannot, change the word. Fix what fails, then repeat with five other agents.
