'use strict';
/* =========================================================
   Écran Grammaire : leçons et phrases à traduire (données : grammaire.js)
   Une phrase a la même structure qu'un mot (mot1, mot2, total1, suite1…) :
   elle suit donc exactement les mêmes règles de répétition espacée.
   ========================================================= */
const LS_GRAM = 'vocab.gram.v1';
const GSTAT = ['total','ok','suite','date','obs','e','h','r'];
let gramItems = [];
const topicOf = id => GRAMMAIRE.find(t => t.id === id);
const plainEn = s => s.replace(/\*/g, '');
const markEn = s => esc(s).replace(/\*(.+?)\*/g, '<b class="hl">$1</b>');
function loadGram(){
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(LS_GRAM) || '{}'); } catch(e){}
  gramItems = GRAMMAIRE.flatMap(t => t.phrases.map(([fr, en, why, alt], i) => {
    const num = t.id + '-' + i, s = saved[num] || {};
    const w = { num, topic: t.id, mot1: fr, mot2: plainEn(en), en, why, alt: alt || [] };
    for (const d of [1, 2]) GSTAT.forEach(k => { w[k + d] = s[k + d] ?? (k === 'date' ? '01/01/2000' : 0); });
    return w;
  }));
}
function saveGram(){
  const o = {};
  for (const w of gramItems) if (w.total1 || w.total2){ o[w.num] = {}; for (const d of [1, 2]) GSTAT.forEach(k => { o[w.num][k + d] = w[k + d]; }); }
  try { localStorage.setItem(LS_GRAM, JSON.stringify(o)); } catch(e){ alert('Impossible d\'enregistrer : ' + e.message); }
}
function resetGram(){ localStorage.removeItem(LS_GRAM); loadGram(); gPlay = null; gView = { v: 'home' }; }

let gView = { v: 'home' };    // écran affiché : home, guide, lesson (id, back), play
let gPlay = null;             // séance : { topic, item, revealed, typed, count, cool, sess, free, undo }
const gDir = () => cfg.gramDir == 2 ? 2 : 1;
const ofTopic = id => id ? gramItems.filter(w => w.topic === id) : gramItems;
const gDue = (w, d) => (isDue(w, d) || isCheckDue(w, d)) && !okToday(w, d);
const gTop = () => { $('main').scrollTop = 0; };

function pickGram(){
  const p = gPlay, d = gDir(), prev = p.item;
  const all = ofTopic(p.topic), cool = w => (p.cool[w.num] || 0) > p.count;
  if (p.free){                                           // entraînement libre : sans statistiques
    const rest = all.filter(w => !p.free.has(w.num)), c = rest.filter(w => w !== prev && !cool(w));
    p.item = rnd(c.length ? c : rest.filter(w => w !== prev)) || rest[0] || null;
  } else {                                               // ratées, puis à réviser, puis nouvelles
    const due = all.filter(w => gDue(w, d)), c = due.filter(w => w !== prev && !cool(w));
    const retry = c.filter(w => isLearning(w, d) && w['suite' + d] == 0 && !w['h' + d]), fresh = all.filter(w => isNew(w, d) && w !== prev);
    p.item = rnd(retry) || rnd(c) || rnd(fresh) || rnd(due.filter(w => w !== prev)) || due[0] || all.find(w => isNew(w, d)) || null;
  }
  p.revealed = false; p.typed = '';
}
function startGram(topic, free){
  gPlay = { topic: topic || null, item: null, revealed: false, typed: '', count: 0, cool: {}, sess: { q: 0, ok: 0 }, free: free ? new Set() : null, undo: null };
  pickGram(); gView = { v: 'play' }; renderGram(); gTop();
}
function revealGram(){
  const p = gPlay; if (!p || !p.item || p.revealed) return;
  p.typed = $('gInput') ? $('gInput').value : ''; p.revealed = true;
  if (cfg.autoSpeak) speak(p.item['mot' + other(gDir())], other(gDir()));
  renderGram();
}
function answerGram(note){
  const p = gPlay; if (!p || !p.item || !p.revealed) return;
  const w = p.item, d = gDir(), juste = note !== 'ko', again = note === 'ko' || (p.free && note === 'hard');
  p.undo = { w, d, before: { ...w }, typed: p.typed, cool: { ...p.cool }, sess: { ...p.sess }, free: p.free && new Set(p.free), hist: { ...histToday() }, day: isoToday() };
  p.count++; p.sess.q++; if (juste) p.sess.ok++;
  if (!again) delete p.cool[w.num]; else p.cool[w.num] = p.count + RETRY_GAP;
  if (p.free){ if (!again) p.free.add(w.num); }
  else {
    if (noter(w, d, note).gained) toast('🎉 Phrase à présent connue !');   // mêmes règles que les mots
    saveGram();
  }
  recordHist(juste);
  pickGram(); renderGram(); gTop();
}
function undoGram(){
  const p = gPlay, u = p && p.undo; if (!u) return;
  Object.assign(u.w, u.before); p.cool = u.cool; p.sess = u.sess; p.free = u.free; p.count--; p.undo = null;
  p.item = u.w; p.typed = u.typed; p.revealed = true;
  hist[u.day] = u.hist; localStorage.setItem(LS_HIST, JSON.stringify(hist));
  saveGram(); renderGram(); toast('Dernière réponse annulée');
}

/* ---- Comparaison de la phrase écrite avec la bonne réponse ---- */
const NUMS = { one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8', nine:'9', ten:'10', twenty:'20', thirty:'30' };
function toks(s, en){
  s = s.replace(/\(.*?\)/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/œ/g, 'oe');
  if (en) s = s.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b|\bcannot\b/g, 'can not').replace(/n't\b/g, ' not')
    .replace(/\blet's\b/g, 'let us').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will')
    .replace(/'s\b/g, ' ~s').replace(/'d\b/g, ' ~d');
  return s.replace(/[^a-z0-9~]+/g, ' ').trim().split(' ').filter(Boolean).map(t => (en && NUMS[t]) || t);
}
// 's = is / has et 'd = would / had : on accepte l'un ou l'autre
const sameTok = (a, b) => a === b || (a === '~s' && /^(is|has)$/.test(b)) || (b === '~s' && /^(is|has)$/.test(a)) || (a === '~d' && /^(would|had)$/.test(b)) || (b === '~d' && /^(would|had)$/.test(a));
function align(u, e){                                     // plus longue suite commune de mots
  const L = Array.from({ length: u.length + 1 }, () => Array(e.length + 1).fill(0));
  for (let i = u.length - 1; i >= 0; i--) for (let j = e.length - 1; j >= 0; j--) L[i][j] = sameTok(u[i], e[j]) ? L[i+1][j+1] + 1 : Math.max(L[i+1][j], L[i][j+1]);
  const out = []; let i = 0, j = 0;
  while (i < u.length || j < e.length){
    if (i < u.length && j < e.length && sameTok(u[i], e[j])){ out.push(['=', e[j]]); i++; j++; }
    else if (j >= e.length || (i < u.length && L[i+1][j] >= L[i][j+1])) out.push(['-', u[i++]]);
    else out.push(['+', e[j++]]);
  }
  return out;
}
function compareGram(w, typed, d){
  const en = d == 1, u = toks(typed, en), refs = en ? [w.mot2, ...w.alt] : [w.mot1];
  let best = null;
  refs.forEach((r, i) => { const a = align(u, toks(r, en)), bad = a.filter(x => x[0] !== '=').length; if (!best || bad < best.bad) best = { a, bad, alt: i > 0 }; });
  return best;
}
function compareHtml(w, typed, d){
  if (!typed.trim()) return '';
  const c = compareGram(w, typed, d), show = t => esc(t.replace('~s', '\'s').replace('~d', '\'d'));
  if (!c.bad) return `<div class="gcmp good">✅ <b>Exact !</b>${c.alt ? ' C\'est une autre façon correcte de le dire.' : ''}</div>`;
  return `<div class="gcmp"><div class="small muted">Ta réponse : ${esc(typed.trim())}</div>
    <div style="margin-top:4px">${c.a.map(([k, t]) => k === '=' ? show(t) : k === '-' ? `<s class="bad">${show(t)}</s>` : `<b class="miss">${show(t)}</b>`).join(' ')}</div>
    <div class="small muted" style="margin-top:4px"><s class="bad">en trop ou faux</s> · <b class="miss">attendu</b>. Une autre formulation peut aussi être juste : à toi de juger.</div></div>`;
}

/* ---- Affichage ---- */
function gramBar(list, d){
  const n = list.length, k = list.filter(w => isKnown(w, d)).length, l = list.filter(w => isLearning(w, d)).length;
  return `<span class="gbar"><i style="width:${k / n * 100}%;background:var(--ok)"></i><i style="width:${l / n * 100}%;background:#e8c23a"></i></span>`;
}
function gramHome(){
  const d = gDir(), due = gramItems.filter(w => gDue(w, d)).length, fresh = gramItems.filter(w => isNew(w, d)).length, known = gramItems.filter(w => isKnown(w, d)).length;
  let h = `<div class="card"><div class="seg">
      <button data-dir="1" class="${d == 1 ? 'on' : ''}">Français → Anglais</button><button data-dir="2" class="${d == 2 ? 'on' : ''}">Anglais → Français</button></div>
    <div class="stats" style="grid-template-columns:repeat(3,1fr);margin:12px 0"><div class="stat"><b>${due}</b><span>À réviser</span></div><div class="stat"><b>${fresh}</b><span>Jamais vues</span></div><div class="stat"><b>${known}/${gramItems.length}</b><span>Phrases connues</span></div></div>
    <div class="row wrap"><button class="btn primary grow" data-go="mix">🎯 Séance mélangée</button><button class="btn ghost grow" data-go="guide">🧭 Quel temps choisir ?</button></div>
    <p class="small muted" style="margin:8px 0 0">La séance mélange tous les temps : à toi de trouver le bon. Pour débuter, choisis plutôt un thème ci-dessous.</p></div>`;
  for (const g of new Set(GRAMMAIRE.map(t => t.groupe))){
    h += `<div class="card"><h2>${esc(g)}</h2>` + GRAMMAIRE.filter(t => t.groupe === g).map(t => {
      const L = ofTopic(t.id), n = L.filter(w => gDue(w, d)).length;
      return `<div class="gtopic"><div><b>${esc(t.titre)}</b>${n ? ` <span class="badge" style="background:#1f5fd1;color:#fff">${n} à réviser</span>` : ''}<div class="small muted">${esc(t.resume)}</div>${gramBar(L, d)}</div>
        <div class="row" style="margin-top:8px"><button class="btn ghost grow vbtn" data-lesson="${t.id}">📖 Leçon</button><button class="btn ghost grow vbtn" data-play="${t.id}">✍️ S'exercer</button></div></div>`;
    }).join('') + '</div>';
  }
  return h;
}
function gramLesson(t, back){
  const ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
  return `<div class="card lesson"><button class="btn ghost vbtn" data-go="${back}">← ${back === 'play' ? 'Retour à l\'exercice' : 'Retour'}</button>
    <h2 style="font-size:20px;margin-top:14px">${esc(t.titre)}</h2><p class="muted" style="margin-top:0">${esc(t.resume)}</p>
    <h3>Quand l'utiliser ?</h3>${ul(t.emploi)}
    <h3>Comment le former ?</h3><table>${t.forme.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</table>
    ${t.indices ? `<h3>Mots qui mettent sur la piste</h3><p><i>${esc(t.indices)}</i></p>` : ''}
    <h3>⚠ Pièges pour les francophones</h3>${ul(t.pieges)}
    <h3>Exemples</h3>${t.phrases.slice(0, 4).map(([fr, en, why], i) => `<div class="gex"><div>${markEn(en)} <button class="speak" style="font-size:17px" data-say="${t.id}-${i}" aria-label="Prononcer">🔊</button></div><div class="small muted">${esc(fr)}</div><div class="small">${esc(why)}</div></div>`).join('')}
    ${back === 'play' ? '' : `<button class="btn primary" style="width:100%;margin-top:14px" data-play="${t.id}">✍️ S'exercer sur ce thème</button>`}</div>`;
}
function gramGuide(){
  return `<div class="card lesson"><button class="btn ghost vbtn" data-go="home">← Retour</button><h2 style="font-size:20px;margin-top:14px">Quel temps choisir ?</h2>
    <p class="muted" style="margin-top:0">Pars de ce que tu veux dire en français, puis touche une ligne pour ouvrir la leçon.</p>
    ${GRAM_GUIDE.map(([fr, en, id]) => `<div class="gguide" data-lesson="${id}" data-back="guide"><span>${esc(fr)}</span><b class="l2">${esc(en)}</b><span class="muted">›</span></div>`).join('')}
    <h3>Les 3 questions à se poser</h3><ul><li><b>Y a-t-il une date ou un moment terminé ?</b> (hier, en 2010) → prétérit, jamais le present perfect.</li><li><b>Est-ce que ça dure encore ?</b> (depuis…) → present perfect avec for ou since.</li><li><b>Est-ce en train de se passer ?</b> → une forme en be + -ing.</li></ul></div>`;
}
function gramPlay(){
  const p = gPlay, d = gDir(), o = other(d), t = p.topic && topicOf(p.topic), w = p.item;
  const head = `<div class="row" style="margin-bottom:10px"><button class="btn ghost vbtn" data-go="home">← Thèmes</button><span class="grow small" style="text-align:center"><b>${esc(t ? t.titre : 'Séance mélangée')}</b>${p.free ? '<br><span class="muted">entraînement libre, sans statistiques</span>' : ''}</span><span class="badge">${p.sess.ok}/${p.sess.q}</span></div>`;
  if (!w) return head + `<div class="card empty"><div class="big">${p.free ? '✅' : '🎉'}</div><h2>${p.free ? 'Entraînement terminé' : 'Terminé pour aujourd\'hui'}</h2>
    <p class="muted">${p.free ? 'Toutes les phrases ont été réussies.' : 'Les phrases réussies reviendront dans les prochains jours, comme les mots.'}</p>
    <div class="row wrap"><button class="btn primary grow" data-go="free">Refaire sans statistiques</button><button class="btn ghost grow" data-go="home">Choisir un thème</button></div></div>`;
  const wt = topicOf(w.topic);
  return head + `<div class="qcard bg${d}" style="cursor:default;min-height:0">
      <div class="qlabel l${d}">${d == 1 ? 'Français' : 'Anglais'}</div>
      <div class="qword l${d}" style="font-size:22px"><span class="t">${esc(w['mot' + d])}</span><button class="speak" data-say="${w.num}" data-d="${d}" aria-label="Prononcer">🔊</button></div>
      ${p.revealed ? `<div class="answer"><div class="qlabel l${o}">${o == 1 ? 'Français' : 'Anglais'}</div>
        <div class="qword l${o}" style="font-size:22px"><span class="t">${o == 2 ? markEn(w.en) : esc(w.mot1)}</span><button class="speak" data-say="${w.num}" data-d="${o}" aria-label="Prononcer">🔊</button></div></div>`
      : `<textarea id="gInput" rows="2" placeholder="Écris ta traduction (facultatif)" autocomplete="off" autocorrect="off" spellcheck="false" lang="${o == 2 ? 'en' : 'fr'}">${esc(p.typed)}</textarea>`}</div>
    ${p.revealed ? compareHtml(w, p.typed, d) : ''}
    <div class="answerbar four"><button class="btn ko" data-go="ko" ${p.revealed ? '' : 'disabled'}>✗ KO</button><button class="btn" data-go="reveal" ${p.revealed ? 'disabled' : ''}>?</button><button class="btn hard" data-go="hard" ${p.revealed ? '' : 'disabled'}>Difficile</button><button class="btn ok" data-go="ok" ${p.revealed ? '' : 'disabled'}>✓ OK</button></div>
    ${p.revealed ? `<div class="card"><div class="small muted">Pourquoi ? · ${esc(wt.titre)}</div><p style="margin:6px 0 10px">${esc(w.why)}</p>
      ${o == 2 && w.alt.length ? `<p class="small muted" style="margin:0 0 10px">Aussi accepté : ${w.alt.map(esc).join(' · ')}</p>` : ''}
      <button class="btn ghost vbtn" data-lesson="${wt.id}" data-back="play">📖 Revoir la leçon</button></div>` : ''}
    <div class="row"><button class="btn ghost grow" data-go="undo" ${p.undo ? '' : 'disabled'}>↶ Annuler</button><button class="btn ghost grow" data-go="skip">Passer ⟶</button></div>`;
}
function renderGram(){
  if (currentScreen !== 'gram') return;
  const v = gView;
  $('gramArea').innerHTML = v.v === 'lesson' ? gramLesson(topicOf(v.id), v.back || 'home') : v.v === 'guide' ? gramGuide() : v.v === 'play' && gPlay ? gramPlay() : gramHome();
  const inp = $('gInput');
  if (inp) inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey){ e.preventDefault(); revealGram(); } };
}
$('gramArea').onclick = e => {
  const b = e.target.closest('[data-go],[data-lesson],[data-play],[data-say],[data-dir]'); if (!b || b.disabled) return;
  const D = b.dataset;
  if (D.say){ const w = gramItems.find(x => x.num === D.say), d = +(D.d || 2); speak(w['mot' + d], d); return; }
  if (D.dir){ cfg.gramDir = +D.dir; saveCfg(); gPlay = null; renderGram(); return; }
  if (D.lesson){ gView = { v: 'lesson', id: D.lesson, back: D.back || 'home' }; renderGram(); gTop(); return; }
  if (D.play){ startGram(D.play); return; }
  switch (D.go){
    case 'mix': startGram(null); break;
    case 'free': startGram(gPlay.topic, true); break;
    case 'reveal': revealGram(); break;
    case 'ok': answerGram('ok'); break;
    case 'hard': answerGram('hard'); break;
    case 'ko': answerGram('ko'); break;
    case 'undo': undoGram(); break;
    case 'skip': pickGram(); renderGram(); break;
    default: gView = { v: D.go }; renderGram(); gTop();
  }
};
document.addEventListener('keydown', e => {
  if (currentScreen !== 'gram' || gView.v !== 'play' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement.tagName)) return;
  if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); revealGram(); }
  else if (e.key === 'ArrowRight') answerGram('ok');
  else if (e.key === 'ArrowUp'){ e.preventDefault(); answerGram('hard'); }
  else if (e.key === 'ArrowLeft') answerGram('ko');
});
loadGram();
