/* Sortwise — the resolver.
   A rule table gives the decision; a TF-IDF k-nearest-neighbour model over the
   item documents decides *which rule* a free-text query is about, and reports
   its own confidence. Anything below the threshold is refused rather than guessed. */

const MODEL = (() => {
  const STOP = new Set(["a", "an", "the", "of", "and", "or", "my", "old", "used", "empty", "some", "with", "for", "in", "on", "to", "from", "is", "it"]);

  function tokenize(text) {
    const words = String(text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1 && !STOP.has(t));
    const out = [];
    for (const w of words) {
      out.push(w.length > 4 ? w.replace(/(ies|es|s)$/, "") : w);
      // Korean compounds are written without spaces: add the two-character
      // pieces of any word of three or more syllables, so "피자박스" also
      // matches "피자" and "박스" in a query.
      if (/^[가-힣]{3,}$/.test(w)) {
        for (let i = 0; i < w.length - 1; i++) out.push(w.slice(i, i + 2));
      }
    }
    return out;
  }

  // documents: one per item, built from every name a person might type
  let docs = [], idf = {}, vectors = [];

  function build() {
    docs = ITEMS.map((it) => ({
      id: it.id,
      tokens: tokenize([it.name, it.ko, ...(it.alt || [])].join(" "))
    }));
    const df = {};
    for (const d of docs) for (const t of new Set(d.tokens)) df[t] = (df[t] || 0) + 1;
    const N = docs.length;
    idf = {};
    for (const t in df) idf[t] = Math.log((N + 1) / (df[t] + 0.5));
    vectors = docs.map((d) => {
      const tf = {};
      for (const t of d.tokens) tf[t] = (tf[t] || 0) + 1;
      const v = {};
      let norm = 0;
      for (const t in tf) {
        const w = (1 + Math.log(tf[t])) * (idf[t] || 0);
        v[t] = w; norm += w * w;
      }
      norm = Math.sqrt(norm) || 1;
      for (const t in v) v[t] /= norm;
      return v;
    });
  }

  function vectorize(query) {
    const tf = {};
    for (const t of tokenize(query)) tf[t] = (tf[t] || 0) + 1;
    const v = {};
    let norm = 0;
    for (const t in tf) {
      const w = (1 + Math.log(tf[t])) * (idf[t] || 0);
      v[t] = w; norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const t in v) v[t] /= norm;
    return v;
  }

  function cosine(a, b) {
    let s = 0;
    for (const t in a) if (b[t]) s += a[t] * b[t];
    return s;
  }

  const THRESHOLD = 0.22;

  function rank(query) {
    if (!vectors.length) build();
    const q = vectorize(query);
    const scored = vectors.map((v, i) => ({ id: docs[i].id, score: cosine(q, v) }))
      .sort((a, b) => b.score - a.score);
    return scored.slice(0, 5);
  }

  function resolve(query) {
    const ranked = rank(query);
    const best = ranked[0];
    const item = ITEMS.find((i) => i.id === best.id);
    const confidence = Math.min(1, best.score / 0.55); // 0.55 cosine ≈ a confident match
    return {
      item,
      confidence,
      accepted: best.score >= THRESHOLD,
      neighbours: ranked.map((r) => ({ item: ITEMS.find((i) => i.id === r.id), score: r.score }))
    };
  }

  function byId(id) { return ITEMS.find((i) => i.id === id); }

  return { build, resolve, rank, byId, tokenize, THRESHOLD };
})();

/* The household log's arithmetic: what share of what you sorted actually left
   the waste stream as material rather than residue. */
const STATS = (() => {
  const RECOVERED = { recycle: 1, food: 1, reuse: 1, special: 0.6, hazardous: 0.5, bulky: 0.5, general: 0 };
  function summarise(log, profileKey) {
    const total = log.length;
    if (!total) return { total: 0, diversion: 0, contamination: 0, mistakes: [], byBin: {} };
    let recovered = 0;
    const byBin = {};
    const mistakes = [];
    for (const entry of log) {
      const item = MODEL.byId(entry.itemId);
      if (!item) continue;
      const recommended = item[profileKey] || item.kr;
      const actual = entry.actual || recommended;
      byBin[actual] = (byBin[actual] || 0) + 1;
      recovered += RECOVERED[actual] ?? 0;
      if (entry.actual && entry.actual !== recommended) mistakes.push({ entry, item });
    }
    return {
      total,
      diversion: Math.round((recovered / total) * 100),
      contamination: Math.round((mistakes.length / total) * 100),
      mistakes,
      byBin
    };
  }
  return { summarise };
})();
