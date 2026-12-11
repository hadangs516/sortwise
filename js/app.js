/* Sortwise — state, rendering, and the household log. */

const KEY = "sortwise.v1";
const DEFAULT = { profile: "kr", log: [], view: "ask", query: "" };

let S = (() => {
  try { return Object.assign(structuredClone(DEFAULT), JSON.parse(localStorage.getItem(KEY) || "{}")); }
  catch (e) { return structuredClone(DEFAULT); }
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2000);
}

MODEL.build();
const P = () => PROFILES[S.profile];

function binOf(item) { return item[S.profile] || item.kr; }
function binName(code) { return P().bins[code] || code; }

/* ---------- ask ---------- */
function renderAsk() {
  const chips = ["greasy pizza box", "black plastic tray", "투명 페트병", "coffee pod", "bubble wrap", "broken mug"];
  const q = S.query || "";
  $("#view-ask").innerHTML = `
    <div class="ask-head">
      <span class="kicker">${esc(P().label)}</span>
      <h1>Where does this actually go?</h1>
      <p class="muted">Type what you are holding. Sortwise decides against your rules, tells you the step that decides the bin, and says how sure it is.</p>
    </div>
    <div class="searchwrap">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      <input id="q" type="search" value="${esc(q)}" placeholder="pizza box, 투명 페트병, coffee pod…" autocomplete="off" aria-label="Search an item"/>
    </div>
    <div class="chips">${chips.map((c) => `<button class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div id="answer"></div>
  `;
  $("#q").addEventListener("input", (e) => { S.query = e.target.value; save(); renderAnswer(); });
  $$("#view-ask [data-chip]").forEach((b) => b.onclick = () => { S.query = b.dataset.chip; save(); $("#q").value = S.query; renderAnswer(); });
  renderAnswer();
}

function renderAnswer() {
  const box = $("#answer");
  const q = (S.query || "").trim();
  if (!q) { box.innerHTML = hintBlock(); return; }
  const res = MODEL.resolve(q);
  if (!res.accepted || !res.item) { box.innerHTML = noMatch(res, q); wireNear(res); return; }

  const item = res.item;
  const code = binOf(item);
  const conf = Math.round(res.confidence * 100);
  box.innerHTML = `
    <div class="result">
      <div class="result-head">
        <div class="bin bin-${code}">
          <span class="label">Goes in</span>
          <span class="value">${esc(binName(code))}</span>
        </div>
        <div class="result-title">
          <h2>${esc(item.name)}</h2>
          <div class="ko">${esc(item.ko)} · ${esc(P().label)}</div>
          <div class="conf">
            <span class="meter"><i style="width:${conf}%"></i></span>
            <span>${conf}% match</span>
            ${conf < 45 ? `<span>· nearest of ${ITEM_COUNT} items — check the prep step</span>` : ``}
          </div>
        </div>
      </div>
      <div class="result-body">
        <div>
          <div class="step"><span class="k">The deciding step</span>${esc(item.prep)}</div>
          <div class="step"><span class="k">Why</span>${esc(item.why)}</div>
        </div>
        <div>
          <div class="step"><span class="k">Before you buy it again</span>${esc(item.avoid)}</div>
          <div class="step"><span class="k">Same item, other rules</span>
            ${Object.keys(PROFILES).filter((k) => k !== S.profile).map((k) => {
              const c = item[k] || item.kr;
              return `<div class="small muted">${esc(PROFILES[k].label.split(" ")[0])}: <strong>${esc(PROFILES[k].bins[c])}</strong></div>`;
            }).join("")}
          </div>
        </div>
      </div>
      <div class="actions">
        <button class="btn primary" data-log="${item.id}">Log it in my kitchen</button>
        <button class="btn" data-wrong="${item.id}">Not this — show neighbours</button>
      </div>
    </div>
  `;
  $("#view-ask [data-log]").onclick = () => logItem(item.id);
  $("#view-ask [data-wrong]").onclick = () => { box.innerHTML = noMatch(res, q, true); wireNear(res); };
}

function hintBlock() {
  return `<div class="panel"><h3>Start with what is in your hand</h3>
    <p class="muted small" style="margin-bottom:0">The resolver knows ${ITEM_COUNT} contested household items across three rule profiles. Ask in English or Korean — "greasy pizza box" and "기름 묻은 피자박스" both land on the same rule.</p></div>`;
}

function noMatch(res, q, forced) {
  // Only real candidates: a neighbour that shares no token with the query scores 0 and is not a guess.
  const near = res.neighbours.filter((n) => n.item && n.score > 0).slice(0, 3);
  return `<div class="nomatch">
    <h3>${forced ? "Which one is it?" : "Not sure enough to answer"}</h3>
    <p class="muted">${forced ? "Here are the closest rules. Pick the one you meant." : `Nothing in the rule table matches “${esc(q)}” closely enough. A wrong bin contaminates more than the item weighs, so Sortwise would rather say so.`}</p>
    <div class="near">
      ${near.map((n) => `<button class="chip" data-pick="${n.item.id}">${esc(n.item.name)} · ${Math.round(Math.min(1, n.score / 0.55) * 100)}%</button>`).join("")}
      <button class="chip" data-go="browse">Browse all ${ITEM_COUNT} rules</button>
    </div>
  </div>`;
}

function wireNear(res) {
  $$("#answer [data-pick]").forEach((b) => b.onclick = () => {
    const item = MODEL.byId(b.dataset.pick);
    S.query = item.name; save(); $("#q").value = S.query; renderAnswer();
  });
}

/* ---------- browse ---------- */
let browseFilter = "all";
function renderBrowse() {
  const bins = Object.keys(P().bins);
  $("#view-browse").innerHTML = `
    <span class="kicker">The rule table</span>
    <h1>${ITEM_COUNT} items people get wrong</h1>
    <p class="muted">Chosen for the arguments: the greasy box, the black tray, the film, the pod. Tap any card to answer it.</p>
    <div class="toolbar">
      <input id="filter" type="search" placeholder="Filter rules…" aria-label="Filter rules"/>
      <div class="filters">${["all", ...bins].map((b) => `<button data-f="${b}" aria-pressed="${browseFilter === b}">${b === "all" ? "All" : esc(P().bins[b])}</button>`).join("")}</div>
    </div>
    <div class="cards" id="cards"></div>
  `;
  const draw = () => {
    const term = ($("#filter").value || "").toLowerCase();
    const list = ITEMS.filter((it) => {
      if (browseFilter !== "all" && binOf(it) !== browseFilter) return false;
      if (!term) return true;
      return [it.name, it.ko, ...(it.alt || [])].join(" ").toLowerCase().includes(term);
    });
    $("#cards").innerHTML = list.map((it) => `
      <div class="card" data-open="${it.id}">
        <div class="t">${esc(it.name)}</div>
        <div class="ko">${esc(it.ko)}</div>
        <span class="tag ${binOf(it)}">${esc(binName(binOf(it)))}</span>
      </div>`).join("") || `<div class="empty">No rules match that filter.</div>`;
    $$("#cards [data-open]").forEach((c) => c.onclick = () => {
      const it = MODEL.byId(c.dataset.open);
      S.query = it.name; save(); go("ask");
      setTimeout(() => { $("#q").value = S.query; renderAnswer(); }, 0);
    });
  };
  $("#filter").addEventListener("input", draw);
  $$("#view-browse [data-f]").forEach((b) => b.onclick = () => { browseFilter = b.dataset.f; renderBrowse(); });
  draw();
}

/* ---------- log ---------- */
function logItem(id) {
  const item = MODEL.byId(id);
  S.log.unshift({ itemId: id, at: Date.now(), recommended: binOf(item), actual: null });
  S.log = S.log.slice(0, 200);
  save(); toast("Logged — now say where it really went");
  go("log");
}

function renderLog() {
  const stats = STATS.summarise(S.log, S.profile);
  const mistakes = S.log.filter((e) => e.actual && e.actual !== e.recommended);
  const rows = S.log.map((e, i) => {
    const item = MODEL.byId(e.itemId);
    if (!item) return "";
    return `<div class="row">
      <div><div class="n">${esc(item.name)}</div><div class="d">${esc(P().bins[e.recommended] || e.recommended)}${e.actual ? ` · actually: ${esc(P().bins[e.actual] || e.actual)}` : " · where did it go?"}</div></div>
      <div>${e.actual ? "" : Object.keys(P().bins).slice(0, 4).map((b) => `<button class="chip" data-actual="${i}" data-bin="${b}" style="font-size:11.5px">${esc(P().bins[b])}</button>`).join(" ")}</div>
      <button data-del="${i}" aria-label="Remove">✕</button>
    </div>`;
  }).join("");

  $("#view-log").innerHTML = `
    <span class="kicker">This week in your kitchen</span>
    <h1>${stats.total ? `${stats.total} items logged` : "Nothing logged yet"}</h1>
    <p class="muted">Log what you actually threw away, then say where it really went. That one extra tap is what turns a sorting app into a measurement.</p>
    <div class="stat-grid">
      <div class="stat"><div class="n">${stats.diversion}%</div><div class="l">left as material</div></div>
      <div class="stat"><div class="n">${stats.contamination}%</div><div class="l">went to the wrong bin</div></div>
      <div class="stat"><div class="n">${stats.total}</div><div class="l">items logged</div></div>
    </div>
    ${Object.keys(stats.byBin).length ? `<div class="panel" style="margin-bottom:18px"><h3>Where your waste went</h3><div class="bars">
      ${Object.entries(stats.byBin).sort((a, b) => b[1] - a[1]).map(([b, n]) => `
        <div class="statbar"><span>${esc(P().bins[b] || b)}</span><span class="track"><i style="width:${(n / stats.total) * 100}%"></i></span><span>${n}</span></div>`).join("")}
    </div></div>` : ""}
    ${mistakes.length ? `<div class="panel" style="margin-bottom:18px"><h3>Your most repeated mistake</h3>
      <p class="small muted" style="margin:0">${esc(MODEL.byId(mistakes[0].itemId).name)} — you logged it as ${esc(P().bins[mistakes[0].actual] || mistakes[0].actual)}, the rule says ${esc(P().bins[mistakes[0].recommended] || mistakes[0].recommended)}. ${esc(MODEL.byId(mistakes[0].itemId).prep)}</p></div>` : ""}
    <div class="rows">${rows || `<div class="empty">Log an item from the Ask screen and it appears here.</div>`}</div>
    <div class="actions" style="padding:18px 0 0">
      <button class="btn" id="printCard">Print the bin card</button>
      <button class="btn" id="clearLog">Clear the log</button>
    </div>
  `;
  $$("#view-log [data-actual]").forEach((b) => b.onclick = () => {
    S.log[Number(b.dataset.actual)].actual = b.dataset.bin; save(); renderLog();
  });
  $$("#view-log [data-del]").forEach((b) => b.onclick = () => { S.log.splice(Number(b.dataset.del), 1); save(); renderLog(); });
  $("#printCard").onclick = () => window.print();
  $("#clearLog").onclick = () => { S.log = []; save(); renderLog(); };
}

/* ---------- model ---------- */
async function renderModel() {
  let ev = null;
  try { ev = await (await fetch("js/eval.json")).json(); } catch (e) { ev = null; }
  const sample = MODEL.resolve("a greasy pizza box from last night");
  $("#view-model").innerHTML = `
    <span class="kicker">How the answer is made</span>
    <h1>Rules decide. The model finds the rule.</h1>
    <p class="muted" style="max-width:70ch">A recycling answer has two parts, and mixing them up is why most apps are wrong. The <strong>decision</strong> is a rule, written per material and per rule profile — a person can read it and argue with it. The <strong>retrieval</strong> is the fuzzy part: a TF-IDF vector space model scores your words against every item's names, and a k-nearest-neighbour vote picks the closest rule.</p>
    <div class="two">
      <div class="panel">
        <h3>The resolver, on a real query</h3>
        <p class="small muted">Query: <code>a greasy pizza box from last night</code></p>
        <table>
          <tr><th>Nearest rule</th><th>Cosine</th></tr>
          ${sample.neighbours.map((n) => `<tr><td>${esc(n.item.name)}</td><td class="num">${n.score.toFixed(3)}</td></tr>`).join("")}
        </table>
        <p class="small muted" style="margin-top:10px">Below the threshold of <code>${MODEL.THRESHOLD}</code> Sortwise refuses and shows candidates instead of answering. Refusing is a feature: a confident wrong bin contaminates the load.</p>
      </div>
      <div class="panel">
        <h3>Held-out accuracy</h3>
        ${ev ? `
          <div class="stat-grid" style="margin:10px 0 0">
            <div class="stat"><div class="n">${Math.round(ev.accuracy * 100)}%</div><div class="l">top-1 on ${ev.n} paraphrases</div></div>
            <div class="stat"><div class="n">${Math.round(ev.refusal * 100)}%</div><div class="l">refused gibberish</div></div>
          </div>
          <p class="small muted" style="margin-top:12px">Measured by <code>tests/eval.py</code>, which holds out ${ev.n} phrasings that are not in the rule table and ${ev.gib} nonsense queries. Run it yourself; the number in the page is written by that script.</p>
          ${ev.misses && ev.misses.length ? `<p class="small" style="margin:12px 0 0"><strong>What it still gets wrong</strong></p>
          <ul class="small muted" style="margin:6px 0 0;padding-left:18px">${ev.misses.map((m) => `<li>“${esc(m.q)}” → ${m.got ? esc(m.got) : "refused"} (should be ${esc(m.want)})</li>`).join("")}</ul>` : ""}
        ` : `<p class="small muted">Run <code>python3 tests/eval.py</code> to regenerate the measurement.</p>`}
      </div>
    </div>
    <div class="panel" style="margin-top:20px">
      <h3>What this model cannot do</h3>
      <p class="small muted" style="margin-bottom:0">It knows ${ITEM_COUNT} items and three rule profiles. It does not know your municipality's list, so every answer ends with the step that decides the bin — and the app says when it is not confident. A vision model that recognises the object in front of the camera is the obvious next step; it is not in this version, because a classifier that is right eight times in ten silently contaminates the other two.</p>
    </div>
  `;
}

/* ---------- about ---------- */
function renderAbout() {
  $("#view-about").innerHTML = `
    <span class="kicker">Rethinking waste — the specific problem</span>
    <h1>Most of what people get wrong is one decision, repeated</h1>
    <p style="max-width:72ch">Household recycling does not fail because people do not care. It fails at a single decision made a hundred times a week — the greasy box, the black tray, the film lid, the pod — and it fails in the direction that costs most: <strong>one wrong item can send a whole load to residue</strong>. In Korea the same household also pays for food waste by weight, so the wrong bin is money as well as material.</p>
    <div class="two" style="margin-top:18px">
      <div class="panel">
        <h3>What Sortwise does about it</h3>
        <p class="small muted">It answers the decision for the item in your hand, against your rules, with the preparation step that actually decides the bin — because "pizza box" is not one answer, "pizza box, greasy half torn off" is.</p>
        <p class="small muted" style="margin-bottom:0">Then it keeps score. Every logged item asks one more question: where did it really go? That turns the household into a measurement instead of an intention.</p>
      </div>
      <div class="panel">
        <h3>How I would know it worked</h3>
        <p class="small muted">1. <strong>Resolution rate</strong> — share of logged items answered without falling back to "not sure". Target above 80% after a week.</p>
        <p class="small muted">2. <strong>Contamination rate</strong> — share of logged items that went to a bin other than the rule's. This is the number the app exists to move, and it is measured, not asserted.</p>
        <p class="small muted" style="margin-bottom:0">3. <strong>Avoided purchases</strong> — each answer ends with the substitute, so the second-order number is how many single-use items never entered the house.</p>
      </div>
    </div>
    <div class="panel" style="margin-top:20px">
      <h3>Why the rules are per place</h3>
      <p class="small muted">The same coffee pod is general waste in Seoul, general in Ohio and general in Lyon — but the same aerosol can is metal recycling in Korea and hazardous waste in the EU, and a plastic bag is curbside in Korea and a store drop-off in the US. An app that gives one global answer is wrong for almost everyone. Sorting the same item under three profiles, side by side, is the honest version.</p>
      <p class="small muted" style="margin-bottom:0">Feasibility, briefly: it is 60 KB of static files, it installs to a phone, it works in a basement with no signal, and every rule is a row a local government could edit. Nothing here needs a server, a camera or a partner.</p>
    </div>
    <div class="panel" style="margin-top:20px">
      <h3>Built with</h3>
      <p class="small muted" style="margin-bottom:0">Vanilla HTML, CSS and JavaScript, no framework and no dependencies. The resolver is 90 lines of TF-IDF and cosine similarity in <code>js/model.js</code>; the rules are data in <code>js/items.js</code>; the test suite drives a real browser and an accuracy harness re-measures the model on held-out phrasings. Built solo for Arbiter Hacks V1, Rethinking Waste track, with AI coding assistance under my direction.</p>
    </div>
  `;
}

/* ---------- routing & wiring ---------- */
const VIEWS = ["ask", "browse", "log", "model", "about"];
function go(v) {
  S.view = v; save();
  VIEWS.forEach((k) => $(`#view-${k}`).classList.toggle("hidden", k !== v));
  $$(".navbtn").forEach((b) => b.setAttribute("aria-current", b.dataset.view === v ? "page" : "false"));
  if (v === "ask") renderAsk();
  if (v === "browse") renderBrowse();
  if (v === "log") renderLog();
  if (v === "model") renderModel();
  if (v === "about") renderAbout();
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-go]");
  if (g) { e.preventDefault(); go(g.dataset.go); }
  const n = e.target.closest(".navbtn");
  if (n) go(n.dataset.view);
});

$("#profileSelect").addEventListener("change", (e) => {
  S.profile = e.target.value; save(); go(S.view);
});

const ITEM_COUNT = ITEMS.length;
$("#profileSelect").value = S.profile;
$("#fitNote").textContent = `${ITEM_COUNT} rules · ${Object.keys(PROFILES).length} rule profiles`;
go(S.view || "ask");

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
