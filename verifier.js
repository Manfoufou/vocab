'use strict';
/* =========================================================
   Vérification d'une traduction sur internet
   Sources gratuites, sans clé : Wiktionary (freedictionaryapi.com) et MyMemory.
   Seul le mot vérifié est envoyé, et seulement quand on touche le bouton.
   ========================================================= */
const VERIF_TIMEOUT = 9000;
const langCode = d => (d == 1 ? cfg.voice1 : cfg.voice2).slice(0, 2).toLowerCase();
const verifCache = new Map();
async function getJson(url){
  if (verifCache.has(url)) return verifCache.get(url);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), VERIF_TIMEOUT);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (r.status === 404) return null;                 // mot absent du dictionnaire
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json(); verifCache.set(url, j); return j;
  } finally { clearTimeout(t); }
}
// Comme normWord, mais en gardant les accents (pour repérer « depeche » / « dépêche »)
function normKeep(s){
  return (s || '').toLowerCase().normalize('NFC').replace(/\(.*?\)/g, ' ').replace(/[’'`]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(ARTICLES, '').trim();
}
// « Robinet, robinetterie (pièce) » -> ["Robinet", "robinetterie"]
const pieces = s => String(s || '').replace(/\(.*?\)/g, ' ').split(/[,;\/=]| - /).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => normWord(x).length >= 2);
const stripArt = s => s.replace(/[’`]/g, "'").replace(/^(l'|d'|s')/i, '').replace(/^(le|la|les|un|une|des|du|se|to|the|a|an)\s+/i, '').trim();
const printable = s => /^[\x20-\x7e\u00a0-\u00ffœŒ’]+$/.test(s);

/* ---- Wiktionary ---- */
async function wiktEntries(lang, piece, withTr){
  const raw = stripArt(piece), low = raw.toLowerCase();
  for (const q of new Set([low, raw, low.replace(/-/g, ' ')])){
    const j = await getJson(`https://freedictionaryapi.com/api/v1/entries/${lang}/${encodeURIComponent(q)}${withTr ? '?translations=true' : ''}`);
    if (j && j.entries && j.entries.length) return j.entries;
  }
  return [];
}
function walkSenses(list, fn){ for (const s of list || []){ fn(s); walkSenses(s.subsenses, fn); } }
// Mot anglais -> traductions dans l'autre langue
async function wiktFromEnglish(piece, target){
  const out = [];
  for (const e of await wiktEntries('en', piece, true))
    walkSenses(e.senses, s => (s.translations || []).forEach(t => { if (t.language && t.language.code === target) out.push(t.word); }));
  return out;
}
// Mot étranger -> définitions anglaises (le Wiktionary anglais donne des équivalents)
async function wiktToEnglish(lang, piece){
  const out = [];
  for (const e of await wiktEntries(lang, piece, false)) walkSenses(e.senses, s => {
    const def = (s.definition || '').replace(/\(.*?\)/g, ' ');
    if (/\b(singular|plural|inflection|participle|spelling|form|feminine|masculine|abbreviation|synonym)\b.*\bof\b/i.test(def)) return;
    def.split(/[,;:]/).map(x => x.replace(/\s+/g, ' ').replace(/[.]+$/, '').trim()).filter(x => x && x.split(' ').length <= 5).forEach(x => out.push(x));
  });
  return out;
}
/* ---- MyMemory : utile pour les expressions, moins fiable ---- */
async function myMemory(piece, from, to){
  const j = await getJson(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(piece)}&langpair=${from}|${to}`);
  return ((j && j.matches) || []).filter(m => +m.match >= .85 && (m['created-by'] === 'MT!' || normWord(m.segment) === normWord(piece)))
    .map(m => String(m.translation || '').replace(/[.;!]+\s*$/, '').trim())
    .filter(t => t && !/MYMEMORY|[<>]/i.test(t) && t.length <= Math.max(40, piece.length * 2)).slice(0, 4);
}

/* ---- Analyse d'une paire ---- */
async function analysePair(m1, m2){
  const c = { 1: langCode(1), 2: langCode(2) }, p = { 1: pieces(m1).slice(0, 3), 2: pieces(m2).slice(0, 3) };
  const cand = { 1: [], 2: [] };                       // propositions pour chaque langue
  let calls = 0, failed = 0;
  const add = async (d, src, promise) => {
    calls++;
    try { for (const t of await promise) if (printable(t)) cand[d].push({ t, src }); }
    catch(e){ failed++; }
  };
  const jobs = [];
  for (const d of [1, 2]) p[d].forEach((x, i) => {
    const o = other(d);
    if (c[d] === 'en') jobs.push(add(o, 'Wiktionary', wiktFromEnglish(x, c[o])));
    else if (c[o] === 'en') jobs.push(add(o, 'Wiktionary', wiktToEnglish(c[d], x)));
    if (i === 0) jobs.push(add(o, 'MyMemory', myMemory(x, c[d], c[o])));
  });
  await Promise.all(jobs);
  if (calls && failed === calls) throw new Error('réseau');
  // regroupement : le dictionnaire avant MyMemory, puis les plus fréquentes d'abord
  const list = {};
  for (const d of [1, 2]){
    const g = new Map();
    for (const x of cand[d]){
      const k = normKeep(x.t); if (!k) continue;
      const e = g.get(k) || { t: x.t, n: 0, src: x.src }; e.n++; if (x.src === 'Wiktionary') e.src = x.src; g.set(k, e);
    }
    list[d] = [...g.values()].sort((a, b) => (a.src === b.src ? b.n - a.n : a.src === 'Wiktionary' ? -1 : 1));
  }
  // comparaison avec la saisie
  const ok = [], fixes = [];
  for (const d of [1, 2]) for (const x of p[d]){
    const k = normWord(x), hits = list[d].filter(e => normWord(e.t) === k);
    if (hits.length){
      ok.push({ d, x, src: hits[0].src });
      if (!hits.some(e => normKeep(e.t) === normKeep(x))) fixes.push({ d, from: x, to: hits[0].t });   // seuls les accents diffèrent
    } else {
      const near = list[d].find(e => { const b = normWord(e.t), L = Math.max(b.length, k.length); return L >= 4 && lev(k, b) <= (L >= 8 ? 2 : 1) && b !== k + 's' && k !== b + 's'; });
      if (near) fixes.push({ d, from: x, to: near.t });
    }
  }
  const mine = { 1: new Set(p[1].map(normKeep)), 2: new Set(p[2].map(normKeep)) };
  for (const d of [1, 2]) list[d] = list[d].filter(e => !mine[d].has(normKeep(e.t))).slice(0, 6);
  return { ok, fixes, list, both: p[1].length > 0 && p[2].length > 0, partial: failed > 0 };
}

/* ---- Liens vers les dictionnaires ---- */
function dictLinks(m1, m2){
  const fr = pieces(m1)[0], en = pieces(m2)[0], q = encodeURIComponent, a = langCode(1), b = langCode(2);
  const L = [];
  if (a === 'fr' && b === 'en'){
    if (en) L.push(['WordReference « ' + stripArt(en) + ' »', 'https://www.wordreference.com/enfr/' + q(stripArt(en))]);
    if (fr) L.push(['WordReference « ' + stripArt(fr) + ' »', 'https://www.wordreference.com/fren/' + q(stripArt(fr))]);
    if (en || fr) L.push(['Linguee (exemples)', 'https://www.linguee.fr/francais-anglais/search?query=' + q(en || fr)]);
  }
  if (en) L.push(['Google Traduction', `https://translate.google.com/?sl=${b}&tl=${a}&op=translate&text=` + q(en)]);
  else if (fr) L.push(['Google Traduction', `https://translate.google.com/?sl=${a}&tl=${b}&op=translate&text=` + q(fr)]);
  return L.map(([t, u]) => `<a class="chip" target="_blank" rel="noopener" href="${esc(u)}">${esc(t)} ↗</a>`).join('');
}

/* ---- Application d'une correction à un texte ---- */
function likeCase(neu, old){ return /^\p{Lu}/u.test(old.trim()) ? neu.charAt(0).toUpperCase() + neu.slice(1) : neu; }
function corrected(old, mode, neu, from){
  if (mode === 'fix'){                                  // remplace seulement le mot mal écrit
    const bare = stripArt(from), art = from.slice(0, from.length - bare.length);
    const val = likeCase(art + stripArt(neu), from);
    return old.includes(from) ? old.replace(from, () => val) : val;
  }
  if (mode === 'add') return old.trim() ? old.trim() + ', ' + neu : neu;
  const notes = (old.match(/\(.*?\)/g) || []).join(' ');   // les précisions entre parenthèses sont conservées
  return likeCase(neu, old || 'A') + (notes ? ' ' + notes : '');
}

/* ---- Panneau ----
   ctx : { box() : élément, get() : [mot1, mot2], set(d, texte) : applique la correction } */
let verifState = null;
// Verdict d'une vérification : ok, fix (faute probable), non (non confirmée), none (introuvable) ; null si un seul mot était saisi
function verdictOf(r){
  if (!r.both) return null;
  if (r.ok.length) return 'ok';
  if (r.fixes.length) return 'fix';
  return r.list[1].length || r.list[2].length ? 'non' : 'none';
}
// Retient sur le mot qu'il a été vérifié (avec le texte vérifié : la mention disparaît si le mot change ensuite)
function setMark(st){
  if (!st.base) return;
  const [a, b] = st.ctx.get(), vf = { res: st.done ? 'fixed' : st.base, d: today(), t: a.trim() + '|' + b.trim() };
  st.mark = vf;
  if (st.ctx.num != null) patchWord(st.ctx.num, w => { w.vf = vf; });
  if (st.ctx.refresh) st.ctx.refresh();
}
const wordKey = w => w.mot1.trim() + '|' + w.mot2.trim();
const VF = { ok:['✅', 'Vérifiée'], fixed:['✅', 'Corrigée après vérification'], fix:['✏️', 'Vérifiée : faute probable'], non:['❓', 'Vérifiée : non confirmée'], none:['❓', 'Vérifiée : introuvable'] };
// Mentions affichées sur la carte et la fiche du mot
function marksHtml(w, withQuar){
  const m = [];
  if (w.vf && w.vf.t === wordKey(w)){ const [i, l] = VF[w.vf.res] || VF.non; m.push(`<span class="mark">🌐 ${i} ${l} le ${esc(w.vf.d.slice(0, 5))}</span>`); }
  if (w.dt) m.push('<span class="mark warn">⚠ Traduction douteuse</span>');
  if (withQuar && w.qt) m.push('<span class="mark">🚧 En quarantaine</span>');
  return m.length ? `<div class="marks">${m.join('')}</div>` : '';
}
// Modifie un mot, y compris dans l'historique d'« Annuler » (sinon annuler une réponse effacerait la modification)
function patchWord(num, fn){
  const w = byNum(num); if (!w) return;
  fn(w); for (const u of undoStack) if (u.before.num == num) fn(u.before);
  saveWords();
}
function startVerif(ctx){
  const [m1, m2] = ctx.get();
  if (!pieces(m1).length && !pieces(m2).length){ toast('Saisis d\'abord un mot'); return; }
  const st = verifState = { ctx, busy: true };
  drawVerif();
  analysePair(m1, m2).then(r => { st.res = r; st.base = verdictOf(r); }, () => { st.err = true; })
    .then(() => { st.busy = false; if (verifState !== st) return; setMark(st); drawVerif(); });
}
function drawVerif(){
  const st = verifState, box = st && st.ctx.box(); if (!box) return;
  const [m1, m2] = st.ctx.get(), links = `<div class="row wrap" style="margin-top:10px">${dictLinks(m1, m2)}</div>`;
  let h = '';
  if (st.busy) h = '<p class="muted small" style="margin:0">Recherche en cours…</p>';
  else if (st.err) h = `<b>${navigator.onLine === false ? '📴 Pas de connexion internet' : '⚠ Les dictionnaires ne répondent pas'}</b><p class="small muted" style="margin:4px 0 0">Réessaie plus tard, ou ouvre un dictionnaire :</p>${links}`;
  else {
    const r = st.res, acts = [];
    const btn = (label, d, mode, to, from) => { acts.push({ d, mode, to, from }); return `<button class="btn ghost vbtn" data-i="${acts.length - 1}">${label}</button>`; };
    if (st.done) h += `<div class="vdone"><span class="grow">✔ ${esc(langName(st.done.d))} : <s>${esc(st.done.old.trim() || '(vide)')}</s> → <b>${esc(st.done.neu)}</b></span><button class="btn ghost vbtn" id="vUndo">↶ Rétablir</button></div>`;
    else if (!r.both) h += r.list[1].length || r.list[2].length ? '<b>💡 Traductions proposées</b>' : '<b>❓ Aucune traduction trouvée</b>';
    else if (r.ok.length) h += `<b>✅ Traduction confirmée</b> <span class="muted small">par ${esc([...new Set(r.ok.map(x => x.src))].join(' et '))}</span>`;
    else if (r.fixes.length) h += '<b>✏️ Faute d\'orthographe probable</b>';
    else if (r.list[1].length || r.list[2].length) h += '<b>❓ Traduction non confirmée</b><p class="small muted" style="margin:4px 0 0">Les dictionnaires proposent autre chose. Ta traduction peut quand même être juste : compare avant de corriger.</p>';
    else h += '<b>❓ Introuvable dans les dictionnaires</b><p class="small muted" style="margin:4px 0 0">C\'est fréquent pour une expression. Regarde sur un des sites ci-dessous.</p>';
    if (!st.done) for (const f of r.fixes) h += `<div class="vrow"><span class="grow">Orthographe : ${esc(f.from)} → <b class="l${f.d}">${esc(likeCase(f.to, f.from))}</b></span>${btn('Corriger', f.d, 'fix', f.to, f.from)}</div>`;
    const old = { 1: m1, 2: m2 };
    const rows = d => r.list[d].map(e => `<div class="vrow"><span class="grow l${d}">${esc(e.t)}${e.src === 'MyMemory' ? ' <span class="muted small">(à vérifier)</span>' : ''}</span>${
      btn(old[d].trim() ? 'Remplacer' : 'Utiliser', d, 'set', e.t)}${old[d].trim() ? btn('+ Ajouter', d, 'add', e.t) : ''}</div>`).join('');
    const sugg = [2, 1].filter(d => r.list[d].length).map(d => `<h3>Propositions en ${esc(langName(d).toLowerCase())}</h3>${rows(d)}`).join('');
    if (sugg) h += (r.ok.length && r.both) || st.done ? `<details><summary class="small muted" style="margin-top:8px">Voir les autres traductions possibles</summary>${sugg}</details>` : sugg;
    if (r.partial) h += '<p class="small muted" style="margin:8px 0 0">Un des dictionnaires n\'a pas répondu : résultat partiel.</p>';
    const w = st.ctx.num != null && byNum(st.ctx.num);
    // Traduction confirmée : pas besoin de « douteuse » ni de quarantaine (sauf pour retirer une mention « douteuse »)
    const sure = st.base === 'ok' && !st.done;
    if (w && (!sure || w.dt)) h += `<div class="row wrap" style="margin-top:10px">
      <button class="btn ghost vbtn" id="vDt">${w.dt ? '✓ Retirer « douteuse »' : '⚠ Marquer « douteuse »'}</button>
      ${st.ctx.quar && !sure ? '<button class="btn ghost vbtn" id="vQt">🚧 Mettre en quarantaine</button>' : ''}</div>`;
    h += links;
    st.acts = acts;
  }
  box.innerHTML = `<div class="card verif">${h}</div>`;
  box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const a = st.acts[+b.dataset.i], was = st.ctx.get()[a.d - 1], neu = corrected(was, a.mode, a.to, a.from);
    st.done = { d: a.d, old: was, neu }; st.ctx.set(a.d, neu); setMark(st); drawVerif();
  });
  const u = box.querySelector('#vUndo');
  if (u) u.onclick = () => { const x = st.done; st.done = null; st.ctx.set(x.d, x.old); setMark(st); drawVerif(); };
  const dt = box.querySelector('#vDt'), qt = box.querySelector('#vQt');
  if (dt) dt.onclick = () => {
    patchWord(st.ctx.num, w => { w.dt = w.dt ? 0 : 1; });
    toast(byNum(st.ctx.num).dt ? '⚠ Traduction marquée « douteuse »' : 'Mention « douteuse » retirée');
    if (st.ctx.refresh) st.ctx.refresh();
    drawVerif();
  };
  if (qt) qt.onclick = () => st.ctx.quar();
}
// Corrige un mot de la base, y compris dans l'historique d'« Annuler » (sinon annuler une réponse effacerait la correction)
function setWordText(num, d, text){
  const w = byNum(num); if (!w) return;
  w['mot' + d] = text;
  for (const u of undoStack) if (u.before.num == num) u.before['mot' + d] = text;
  saveWords();
}
const verifTestCtx = num => ({ num, box: () => cur && cur.num == num ? $('verifBox') : null, get: () => [byNum(num).mot1, byNum(num).mot2],
  set: (d, t) => setWordText(num, d, t), refresh: renderTest,
  quar: () => { setQuar(num, true); verifState = null; renderTest(); } });
const verifEditCtx = () => { const num = editingNum; return { num, box: () => $('editVerif'), get: () => [$('editMot1').value, $('editMot2').value],
  set: (d, t) => { $('editMot' + d).value = t; runDup(); },
  refresh: () => { const w = num != null && byNum(num); $('editMarks').innerHTML = w ? marksHtml(w, true) : ''; },
  quar: num == null ? null : () => { setQuar(num, true); openEdit(num); } }; };
$('editVerifBtn').onclick = () => startVerif(verifEditCtx());
