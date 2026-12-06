# Missed Call: theory notes

Each mechanic, and the reading it comes from. Readings are in `materials/drive_readings/`.

| Mechanic | Theory | Source |
|---|---|---|
| The event never changes: "Maa · 3 missed calls" | Meaning sits with the reader, not the text | Barthes, "The Death of the Author": a text's unity lies in its destination |
| Three taps: cause, bodily sign, passing feeling | Rasa sutra: vibhava + anubhava + vyabhichari = rasa | Bharata, Natyashastra 6; course lecture notes in `Abhinavagupta.pdf` |
| The anubhava (body) must support the winning rasa, or the result is false | A rasa with no bodily sign is not rasa | Natyashastra 6 (anubhavas listed per rasa) |
| Incoherent combinations give a glitch ending | Rasabhasa: a semblance of rasa when the bhavas do not cohere | Later alankara tradition; reading on Abhinavagupta |
| Ten seconds with no input gives the secret ending | Shanta, the ninth rasa: the mind at rest | Abhinavagupta, `Abhinavagupta's Aesthetics as a Speculative Paradigm.pdf` |
| Same scene, ten outcomes; the grid shows what you produced | Rasa happens in the spectator, not in the character or poet | Bhatta Nayaka, as read by Pollock (quoted in `Abhinavagupta.pdf`) |
| Full-frame colour grade per ending | Bharata gives each rasa a colour | Natyashastra 6. Not in the course readings, so cite the Natyashastra directly |
| Rules (system) vs cab scene (fiction) vs taps (interaction) | Games as three models | Juul (course deck) |

## Colours used

| Rasa | Bharata's colour | Hex |
|---|---|---|
| Shringara | shyama, dark blue-black | #1f2b66 |
| Hasya | sita, white | #f4f1ea |
| Karuna | kapota, dove-grey | #8e9096 |
| Raudra | rakta, red | #c3161c |
| Vira | gaura, golden | #d99a22 |
| Bhayanaka | krishna, black | #050505 |
| Bibhatsa | nila, blue | #2152c4 |
| Adbhuta | pita, yellow | #f2d01c |
| Shanta | none in Bharata; off-white is my choice | #e6e1d3 |

## How the engine decides

Every option adds points to the rasas it can evoke (`rasa.js`). The top rasa wins only if it scores 4 or more, leads the next by at least 1, and the chosen anubhava supports it. Otherwise the ending is rasabhasa.

Of the 125 combinations (5 x 5 x 5), 43 end in rasabhasa and every rasa is reachable by at least 5 combinations. The full table is in `data/rasa_map.json`.

The vibhava list and stories are mine. Bharata's own vibhavas are courtly (gardens, moonlight, separation from a lover); the cab, the offer letter and the family WhatsApp group are a modern transposition.

## Open checks before submission

- Verify the colour list against a Natyashastra translation (Ghosh, ch. 6, verses 42 to 43), since the course folder does not have it.
- Check that Juul's deck uses the "three models" wording before citing it in the reflection.
