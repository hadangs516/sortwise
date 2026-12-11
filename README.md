# Sortwise

**Where does this actually go?**
Built for [Arbiter Hacks V1](https://arbiter-hacks-v1.devpost.com/) — Theme track: *Rethinking Waste*.

Live app: **https://hadangs516.github.io/sortwise/**

---

## The problem it targets

Household recycling rarely fails because people do not care. It fails at one decision made a hundred times a week — the greasy box, the black tray, the film lid, the pod — and it fails toward the expensive outcome, because one wrong item can turn a load of material into residue. In Korea the same household also pays for food waste by weight, so the wrong bin costs money as well as material.

Sortwise answers that decision for the item in your hand, against your rules, with the preparation step that actually decides the bin ("pizza box" is not an answer; "pizza box, greasy half torn off" is). Then it keeps score of what the household really did with it.

## How I would measure whether it worked

1. **Resolution rate** — share of logged items answered without falling back to "not sure". Target >80% after a week.
2. **Contamination rate** — share of logged items that went to a bin other than the rule's, self-reported with one tap. This is the number the app exists to move.
3. **Avoided purchases** — every answer ends with a substitute, so a second-order count is how much single-use never entered the house.

The app shows (1) and (2) live on the Log screen from the user's own entries, and the model's own accuracy is measured by a script, not asserted (`tests/eval.py`, numbers below).

## What it does

| Screen | What it is |
| --- | --- |
| **Ask** | Type an item in English or Korean. You get the bin for your rule profile, the deciding preparation step, why it matters, and what to buy instead. The confidence is shown; below the threshold the app refuses and offers candidates rather than guessing. |
| **Rules** | The whole rule table — 86 contested items — filtered by bin, searchable. The same item can be opened under another profile. |
| **Log** | One tap adds an item, a second tap says where it really went. From that: share that left as material, share that went to the wrong bin, and your most repeated mistake with the prep step that fixes it. Printable bin card. |
| **Model** | The resolver's actual nearest neighbours for a real query, the held-out accuracy, the threshold, and the current misses. |
| **Why** | The problem, the measurement plan, why rules must be per place, and what the build is. |

## Three rule profiles, on purpose

`kr` (Korea curbside), `us` (US curbside), `eu` (European household). The same object gets different answers: an aerosol can is metal recycling in Korea and hazardous waste in the EU; a plastic carrier bag is curbside in Korea and a store drop-off in the US; a greasy pizza box is general waste in Seoul and Ohio and paper recycling in parts of Europe. An app that gives one global answer is wrong for almost everyone — so the rule table stores a decision per profile and the UI shows the other two beside it.

## How the resolver works

Two parts, deliberately separated:

- **The decision is a rule.** `js/items.js` is data: 86 items × 3 profiles, each with the preparation step, the reason, and a substitute. A local government could edit one row without touching code.
- **Retrieval is a model.** `js/model.js` builds TF-IDF vectors over every name a person might type (English name, Korean name, aliases) and scores the query by cosine similarity, taking the k nearest rules. Confidence is the top cosine normalised against 0.55; below a cosine of **0.22** the app abstains.

That abstention is the design decision I care most about: a classifier that is right eight times in ten silently contaminates the other two, so the app says "not sure" and shows neighbours.

Measured (`tests/eval.py`, 40 held-out phrasings — 30 English, 10 Korean — plus 9 nonsense queries):

```
top-1 accuracy: 40/40 = 1.000
refused gibberish: 9/9 = 1.000
```

A perfect score on a set I wrote myself is the weakest kind of evidence, and the harness is honest about what it is: it shows the resolver handles paraphrase and Korean compounds written without a space, not that it generalises to every municipality's wording. The number on the Model screen is written by that script — the page cannot claim a score the code did not earn.

## Stack

Vanilla HTML, CSS and JavaScript. No framework, no build step, no dependencies (~65 KB). Static, installable, offline via a service worker; state in `localStorage`; every rule local.

```
index.html            shell
css/app.css           one stylesheet, "sorting station" look
js/items.js           86 rules × 3 profiles (data)
js/model.js           TF-IDF, cosine kNN, abstention; log statistics
js/app.js             state, views, log, printing
js/eval.json          measured accuracy, written by tests/eval.py
sw.js                 offline cache
tests/eval.py         accuracy harness (runs the real model in Chromium)
tests/smoke.py        end-to-end test: query, refusal, profile switch, Korean query, log, browse, model page, persistence, offline reload
tests/shots.py        screenshots for QA and the demo video
```

Run locally:

```bash
python3 -m http.server 8080     # http://localhost:8080
python3 tests/eval.py           # rewrites js/eval.json
python3 tests/smoke.py          # needs Playwright + Chromium
```

## What I wrote myself, and what tools did

Product, rule content (the 86 items, their per-profile decisions and prep steps), the model choice and threshold, the measurement plan, and every test were directed and reviewed by me; the code was written with an AI coding assistant (Claude, through the Pickle assistant) in a pair-programming loop during the hackathon. The demo video's narration is synthesized speech (the `edge-tts` Microsoft neural voice `en-US-AndrewNeural`), scripted by me and generated, not recorded by a human; the screen it shows is a real recorded browser session. No third-party code, library or template is included.

## What is next

1. **A camera** — on-device image classification for the object in front of you, with the same abstention rule and a visible confidence, because an overconfident vision model is how contamination happens at scale.
2. **Municipality data** — the rule table is already per place; the next step is importing official lists per district so the app can say "your building's list" instead of "Korea".
3. **A household report for the building** — aggregated, anonymous, offline-exportable, so a building manager can see which item causes most of the contamination.
