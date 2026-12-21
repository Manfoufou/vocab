'use strict';
/* =========================================================
   Phrase d'exemple pour un mot
   Source : Tatoeba.org (phrases traduites par des bénévoles, licence CC BY 2.0 FR).
   Seul le mot cherché est envoyé, et seulement quand on touche le bouton.
   La phrase gardée est rangée avec le mot : w.ex = { 1: texte, 2: texte, src, id }
   (elle reste sur l'appareil et n'est pas dans l'export global.txt).
   ========================================================= */
const ISO3 = { fr:'fra', en:'eng', es:'spa', de:'deu', it:'ita', pt:'por', nl:'nld', ru:'rus', zh:'cmn', ja:'jpn', ar:'ara' };
const EX_PAGE = 3, EX_MAX = 110;
const exMain = () => langCode(1) === 'fr' ? 2 : 1;      // langue étudiée (l'anglais) : c'est elle que la phrase illustre
const EX_VULGAR = /\b(fuck\w*|shit\w*|bitch\w*|cunt|dick|cock|pussy|whore\w*|slut\w*|tap that|putes?|putain|salopes?|salauds?|encul\w*|baiser? (?:avec|une)|me la (?:taperais|ferais)|bites?|couilles?|connard\w*|connasse|merde\w*|chier|niquer?)\b/i;
// mots « vides » des fiches : « to boost one's ego », « aider qqn »
const EX_FILLER = /\b(s\.?b|s\.?o|s\.?th|smb|smth|somebody|someone|something|one's|qqn|qqch|qn|qch|qc|quelqu'un|quelque chose)\b/gi;
const exWords = s => normWord(s).split(' ').filter(Boolean);

// Texte à chercher : la première traduction de la fiche, sans article ni précision
function exQuery(text){
  const p = stripArt(pieces(text)[0] || ''), c = p.replace(EX_FILLER, ' ').replace(/[^\p{L}\p{N}']+/gu, ' ').replace(/\s+/g, ' ').trim();
  return { q: c, exact: c === p.replace(/[^\p{L}\p{N}']+/gu, ' ').trim() };
}
// La phrase contient-elle le mot ? (pluriels et conjugaisons régulières acceptés : comparaison du début des mots)
const stem = t => t.length <= 4 ? t : t.slice(0, Math.max(4, t.length - 2));
const sameWord = (a, t) => t.length <= 3 ? a === t || a === t + 's' : a.startsWith(stem(t)) && a.length <= t.length + 4;
function exHas(sentence, text){
  const s = exWords(sentence);
  return pieces(text).some(p => { const t = exWords(p.replace(EX_FILLER, ' ')); return t.length > 0 && t.every(x => s.some(a => sameWord(a, x))); });
}
// d : langue cherchée ; want : traduction attendue, pour préférer la version qui la contient
async function tatoeba(d, text, want){
  const { q, exact } = exQuery(text); if (!q) return [];
  const a = ISO3[langCode(d)], b = ISO3[langCode(other(d))]; if (!a || !b) return [];
  const url = x => `https://api.tatoeba.org/v1/sentences?lang=${a}&trans:lang=${b}&q=${encodeURIComponent(x)}&sort=relevance&limit=40`;
  let j = await getJson(url(exact && q.includes(' ') ? `"${q}"` : q));
  if (exact && q.includes(' ') && !(j && j.data || []).length) j = await getJson(url(q));
  return (j && j.data || []).filter(x => !x.is_unapproved).map(x => {
    const tr = (x.translations || []).flat().filter(t => t.lang === b && !t.is_unapproved);
    const t = tr.find(t => exHas(t.text, want)) || tr.find(t => t.is_direct) || tr[0];
    return t && { [d]: x.text, [other(d)]: t.text, id: x.id, src: 'tatoeba' };
  }).filter(Boolean);
}
// Le site répond lentement aux requêtes multiples : on cherche d'abord dans la langue étudiée,
// puis dans l'autre seulement s'il manque des phrases contenant les deux mots.
async function findExamples(m1, m2){
  const main = exMain(), m = { 1: m1, 2: m2 };
  const found = []; let failed = 0, calls = 0, list = [];
  for (const d of [main, other(main)]){
    if (!exQuery(m[d]).q) continue;
    calls++;
    try { found.push(...await tatoeba(d, m[d], m[other(d)])); } catch(e){ failed++; }
    list = rankExamples(found, m1, m2);
    if (list.filter(x => x.sure).length >= EX_PAGE) break;
  }
  if (calls && failed === calls) throw new Error('réseau');
  return list;
}
function rankExamples(found, m1, m2){
  const seen = new Set(), out = [];
  for (const x of found){
    const k = normWord(x[2]);
    if (seen.has(k) || x[1].length > EX_MAX || x[2].length > EX_MAX || EX_VULGAR.test(x[1]) || EX_VULGAR.test(x[2])) continue;
    seen.add(k);
    const h1 = exHas(x[1], m1), h2 = exHas(x[2], m2), n = x[2].split(/\s+/).length;
    if (!h1 && !h2) continue;
    x.sure = h1 && h2;                                   // les deux mots de la fiche y sont : c'est le bon sens
    x.score = (x.sure ? 100 : 0) - Math.abs(n - 8) - (n < 4 ? 8 : 0);
    out.push(x);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 15);
}

// Enregistre la phrase, y compris dans l'historique d'« Annuler »
function setExample(num, ex){
  const put = w => { if (ex) w.ex = ex; else delete w.ex; };
  const w = byNum(num); if (!w) return;
  put(w); for (const u of undoStack) if (u.before.num == num) put(u.before);
  saveWords();
}
// Met en évidence le mot étudié dans la phrase
function exMark(sentence, text){
  const t = pieces(text).flatMap(p => exWords(p.replace(EX_FILLER, ' '))).filter(x => x.length > 1);
  return sentence.split(/([\p{L}\p{N}]+)/u).map((s, i) => i % 2 && t.some(x => sameWord(normWord(s) || s.toLowerCase(), x)) ? `<b class="hl">${esc(s)}</b>` : esc(s)).join('');
}

/* ---- Panneau ---- */
let exState = null;      // { num, box, busy, err, res, page, form }
function drawEx(num, boxId){
  const box = $(boxId), w = byNum(num); if (!box || !w) return;
  if (!exState || exState.num !== num || exState.box !== boxId) exState = { num, box: boxId, page: 0 };
  const st = exState, main = exMain(), sub = other(main);
  const pair = x => `<div class="l${main}">${exMark(x[main], w['mot' + main])}</div>${x[sub] ? `<div class="small muted">${exMark(x[sub], w['mot' + sub])}</div>` : ''}`;
  const say = `<button class="speak" data-x="say" aria-label="Prononcer la phrase">🔊</button>`;
  const b = (x, t, cls = 'ghost') => `<button class="btn ${cls} vbtn" data-x="${x}">${t}</button>`;
  // Pendant le test, la phrase gardée s'affiche dans la carte, sous la réponse : visible sans faire défiler
  const card = boxId === 'exBox' ? $('exCard') : null, line = w.ex ? `<div class="exline"><div class="grow">${pair(w.ex)}</div>${say}</div>` : '';
  if (card){ card.innerHTML = line; const s = card.querySelector('[data-x]'); if (s) s.onclick = e => { e.stopPropagation(); speak(w.ex[main], main); }; }
  let h = '';
  if (st.form){
    h = `<b>✍ Ma phrase</b>
      <label class="f l${main}">${esc(langName(main))}</label><textarea id="exT${main}" rows="2">${esc(st.form[main])}</textarea>
      <label class="f l${sub}">${esc(langName(sub))} (facultatif)</label><textarea id="exT${sub}" rows="2">${esc(st.form[sub])}</textarea>
      <div class="row" style="margin-top:10px">${b('cancel', 'Retour')}${b('save', 'Enregistrer', 'primary grow')}</div>`;
  } else if (st.busy) h = '<p class="muted small" style="margin:0">Recherche de phrases… (quelques secondes)</p>';
  else if (st.err) h = `<b>${navigator.onLine === false ? '📴 Pas de connexion internet' : '⚠ Le site de phrases ne répond pas'}</b>
      <p class="small muted" style="margin:4px 0 8px">Réessaie plus tard, ou écris ta propre phrase.</p><div class="row wrap">${b('find', 'Réessayer')}${b('write', '✍ Écrire la mienne')}${b('close', 'Fermer')}</div>`;
  else if (st.res){
    const list = st.res.slice(st.page * EX_PAGE, (st.page + 1) * EX_PAGE);
    h = list.length ? '<b>💬 Choisis une phrase à garder</b>' : '<b>❓ Aucune phrase trouvée</b><p class="small muted" style="margin:4px 0 0">C\'est fréquent pour une expression : écris la tienne.</p>';
    h += list.map((x, i) => `<div class="vrow"><div class="grow">${pair(x)}${x.sure ? '' : '<div class="small muted">⚠ Le mot a peut-être un autre sens ici</div>'}</div><button class="btn ghost vbtn" data-keep="${st.page * EX_PAGE + i}">Garder</button></div>`).join('');
    h += `<div class="row wrap" style="margin-top:10px">${st.res.length > EX_PAGE ? b('more', '↻ D\'autres phrases') : ''}${b('write', '✍ Écrire la mienne')}${b('close', 'Fermer')}</div>`;
  } else if (w.ex){
    const src = w.ex.src === 'tatoeba' ? `<a class="muted" target="_blank" rel="noopener" href="https://tatoeba.org/fr/sentences/show/${+w.ex.id}">Tatoeba, CC BY ↗</a>` : 'Ma phrase';
    h = `${card ? '' : `<b>💬 Phrase d'exemple</b>${line}`}
      <div class="row small muted"${card ? '' : ' style="margin-top:8px"'}><span class="grow">${card ? '💬 ' : ''}${src}</span>${b('find', 'Changer')}${b('write', '✎')}${b('del', '🗑')}</div>`;
  } else {
    box.innerHTML = `<button class="btn ghost" data-x="find" style="width:100%;margin-bottom:12px">💬 Phrase d'exemple</button>`;
    box.firstChild.onclick = () => searchEx(w, boxId); return;
  }
  box.innerHTML = `<div class="card verif">${h}</div>`;
  const redraw = () => drawEx(num, boxId);
  box.querySelectorAll('[data-keep]').forEach(k => k.onclick = () => {
    const x = st.res[+k.dataset.keep]; setExample(num, { 1: x[1], 2: x[2], src: x.src, id: x.id }); st.res = null; redraw(); toast('Phrase enregistrée');
  });
  const act = {
    find: () => searchEx(w, boxId),
    more: () => { st.page = (st.page + 1) * EX_PAGE >= st.res.length ? 0 : st.page + 1; redraw(); },
    write: () => { st.form = { 1: w.ex?.[1] || '', 2: w.ex?.[2] || '' }; redraw(); $('exT' + main).focus(); },
    cancel: () => { st.form = null; redraw(); },
    close: () => { st.res = null; st.err = false; redraw(); },
    say: () => speak(w.ex[main], main),
    del: () => { if (!confirm('Supprimer cette phrase ?')) return; setExample(num, null); redraw(); },
    save: () => {
      const v = { 1: $('exT1').value.replace(/\s+/g, ' ').trim(), 2: $('exT2').value.replace(/\s+/g, ' ').trim() };
      if (!v[main]){ toast('Écris d\'abord une phrase en ' + langName(main).toLowerCase()); return; }
      if (!(w.ex && w.ex[1] === v[1] && w.ex[2] === v[2])) setExample(num, { ...v, src: 'moi' });
      st.form = null; st.res = null; st.err = false; redraw(); toast('Phrase enregistrée');
    }
  };
  box.querySelectorAll('[data-x]').forEach(e => e.onclick = act[e.dataset.x]);
}
function searchEx(w, boxId){
  const st = exState = { num: w.num, box: boxId, page: 0, busy: true };
  drawEx(w.num, boxId);
  findExamples(w.mot1, w.mot2).then(r => { st.res = r; }, () => { st.err = true; }).then(() => { st.busy = false; if (exState === st) drawEx(w.num, boxId); });
}
