## Inspiration

Recycling does not fail because people do not care. It fails at one decision, made a hundred times a week, in your hand, usually in a hurry: the greasy box, the black tray, the film lid, the coffee pod. And it fails toward the expensive outcome — one wrong item can turn a whole load of material into residue. In Korea the same household also pays for food waste by weight, so the wrong bin costs money as well as material.

Every app I tried answered the wrong question. They tell you "recycling is important", or they classify a photo into a category with no preparation step, or they give one global answer that is wrong in half the world. None of them answered the thing that actually decides the bin: what do I do to this object, here, before it goes in.

## What it does

**Ask.** Type what you are holding, in English or Korean. Sortwise returns the bin for your rule profile, the preparation step that actually decides it ("tear off the greasy half"), why that matters, what to buy instead, and the answer under the other two rule profiles. It shows its confidence, and below a cosine threshold it refuses and offers the nearest candidates instead of guessing.

**Rules.** The full rule table: 86 contested household items, filterable by bin, searchable, each openable as an answer.

**Log.** One tap logs an item; a second tap says where it really went. From that: the share of your waste that left as material, the share that went to the wrong bin, where your waste actually went, and your most repeated mistake with the step that fixes it. The whole thing prints as a bin card for the kitchen wall.

**Model.** The resolver's real nearest neighbours for a query, the held-out accuracy, the threshold, and the current misses.

## The specific waste problem, and how I would measure whether it worked

The problem is **contamination at the household decision point**: the single wrong item that downgrades a load. Sortwise targets that decision directly and then measures three things:

1. **Resolution rate** — share of logged items answered without falling back to "not sure". Target above 80% after a week.
2. **Contamination rate** — share of logged items that went to a bin other than the rule's, self-reported with one tap. This is the number the app exists to move, and it is computed from the user's own entries rather than asserted.
3. **Avoided purchases** — every answer ends with a substitute, so the second-order number is how many single-use items never entered the house.

## How I built it

Vanilla HTML, CSS and JavaScript — no framework, no build step, no dependencies, about 65 KB. Static, installable, offline.

- `js/items.js` is the rule table: 86 items × 3 rule profiles (Korea curbside, US curbside, European household), each with the deciding preparation step, the reason, and a substitute. It is data, so a local government could correct one row without touching code.
- `js/model.js` holds the resolver. TF-IDF vectors are built over every name a person might type — English name, Korean name, aliases, plus the two-syllable pieces of any Korean word of three or more syllables, because Korean compounds are written without spaces and "피자박스" has to answer a query for "피자". A query is scored by cosine similarity, nearest rule wins. Confidence is the top cosine normalised against 0.55; below 0.22 the app abstains. The same file computes the log statistics.
- `js/app.js` is state and rendering, with a small `localStorage` store and one function per screen.
- `sw.js` precaches everything, so the app works with no signal — which matters because the bin is in the basement.
- `tests/eval.py` measures the resolver on 40 held-out phrasings (30 English, 10 Korean) and 9 nonsense queries, then writes `js/eval.json`, which is the number the Model screen displays. The page cannot show a score the code did not earn.
- `tests/smoke.py` drives a real Chromium: query, refusal, profile switching, a Korean query, logging, statistics, browse filter, the model page, persistence and an offline reload.

## Challenges

- **Separating the rule from the retrieval.** My first version was one fuzzy match to a bin. That is exactly the design that fails silently. Splitting it — a written rule that decides, a model that finds the rule — made the abstention possible, and abstention is what makes the app safe.
- **Three rule profiles, honestly.** Writing the same object three times forced me to notice where the conventional wisdom is local: an aerosol can is metal recycling in Korea and hazardous waste in the EU, a plastic carrier bag is curbside in Seoul and a store drop-off in Ohio.
- **Making the measurement real.** "It raises awareness" is not a number. The log needed one extra tap — where did it really go — before any claim about contamination could be made.
- **Measuring without lying to myself.** The first eval run was 27/30, and I fixed the misses with aliases rather than with a lower threshold. The current run is 40/40, which is worth exactly as much as the fact that I wrote the questions myself: the honest claim is that it handles paraphrase and Korean compounds, not that it is right about everything.

## Accomplishments I am proud of

- 40/40 top-1 accuracy on the held-out phrasings (30 English, 10 Korean), and 9/9 nonsense queries refused — the refusal is the part I care about most.
- A rule table that stores disagreement between places instead of hiding it.
- A log that produces a contamination number from the user's own behaviour, not from a survey.

## What I learned

- An abstention rule is a product decision, not a technical one: a confident wrong bin contaminates more than the item weighs.
- The model is the small part. 80% of the work is the rule content, and content is where trust is won or lost.
- If a claim cannot be recomputed from data the app holds, it does not belong on the screen.

## What is next

1. **A camera** — on-device classification of the object in front of you, with the same abstention rule and visible confidence.
2. **Municipality data** — importing official district lists so the app says "your building's list" instead of "Korea".
3. **A building-level report** — aggregated, anonymous, offline-exportable, so a building manager can see which item causes most of the contamination.

## What I used tools for

Product, the rule content (the 86 items, their per-profile decisions and preparation steps), the model choice and threshold, the measurement plan and every test were directed and reviewed by me. The code was written with an AI coding assistant (Claude, through the Pickle assistant) in a pair-programming loop during the hackathon. The demo video's narration is synthesized speech (`edge-tts`, the Microsoft neural voice `en-US-AndrewNeural`), scripted by me and generated; the screen it shows is a real recorded browser session. No third-party code, library or template is included.
