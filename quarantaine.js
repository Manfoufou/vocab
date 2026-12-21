'use strict';
/* =========================================================
   Quarantaine : mots mis de côté (w.qt = date), qui ne sont plus posés.
   On les reprend ici quand on veut : corriger, réintégrer ou supprimer.
   Le mot garde ses statistiques pendant la quarantaine.
   ========================================================= */
let qSel = null;
const quarList = () => words.filter(w => w.qt).sort((a, b) => dateKey(a.qt) - dateKey(b.qt) || a.num - b.num);
function openQuar(num){ qSel = num ?? null; verifState = null; show('quar'); }
function setQuar(num, on){
  patchWord(num, w => { w.qt = on ? today() : 0; });
  if (on && cur && cur.num == num) cur = null;
  toast(on ? '🚧 Mot mis en quarantaine : il ne sera plus posé' : '↩ Mot réintégré : il sera de nouveau posé');
}
function renderQuar(){
  const L = quarList(), box = $('quarArea');
  let h = `<div class="card"><h2>🚧 Mots en quarantaine (${L.length})</h2>
    <p class="small muted" style="margin:0">Ils ne sont plus posés. Corrige-les et réintègre-les, ou supprime-les. Leurs statistiques sont conservées.</p></div>`;
  if (!L.length){
    box.innerHTML = h + `<div class="card empty"><div class="big">✨</div><h2>Aucun mot en quarantaine</h2>
      <p class="muted">Après une vérification en ligne peu concluante, « 🚧 Mettre en quarantaine » met le mot de côté ici.</p>
      <button class="btn primary" onclick="show('test')">Revenir au test</button></div>`;
    return;
  }
  const w = L.find(x => x.num == qSel) || L[0], i = L.indexOf(w);
  qSel = w.num;
  h += `<div class="card">
      <div class="row"><h2 class="grow">Mot n°${w.num}</h2><span class="badge">${i + 1} / ${L.length}</span></div>
      <div class="small muted">En quarantaine depuis le ${esc(w.qt)}</div><div id="qMarks">${marksHtml(w, true)}</div>
      <label class="f l1">Mot ${esc(cfg.lang1)}</label><textarea id="qMot1" rows="2">${esc(w.mot1)}</textarea>
      <label class="f l2">Mot ${esc(cfg.lang2)}</label><textarea id="qMot2" rows="2">${esc(w.mot2)}</textarea>
      <button class="btn ghost" id="qVerif" style="width:100%;margin-top:10px">🌐 Vérifier ou traduire en ligne</button>
      <div id="qVerifBox" style="margin-top:10px"></div>
      <button class="btn ok" id="qBack" style="width:100%;margin-top:12px">✓ Enregistrer et réintégrer</button>
      <div class="row" style="margin-top:10px">
        <button class="btn ghost grow" id="qKeep">${L.length > 1 ? 'Laisser et passer au suivant ⟶' : 'Laisser en quarantaine'}</button>
        <button class="btn danger" id="qDel">🗑 Supprimer</button></div>
    </div>
    <div class="list">${L.map(x => `<div class="li" data-num="${x.num}"${x === w ? ' style="background:var(--l1-soft)"' : ''}>
      <span class="l1">${esc(x.mot1.trim())}</span><span class="n">${x.dt ? '⚠' : ''}</span><span class="l2">${esc(x.mot2.trim())}</span><span class="n">›</span></div>`).join('')}</div>`;
  box.innerHTML = h;
  const texts = () => [$('qMot1').value.replace(/[\t\r\n]+/g, ' '), $('qMot2').value.replace(/[\t\r\n]+/g, ' ')];
  const save = () => {
    const [a, b] = texts();
    if (!a.trim() || !b.trim()){ alert('Vous ne pouvez pas laisser des champs vides'); return false; }
    if (a !== w.mot1) setWordText(w.num, 1, a);
    if (b !== w.mot2) setWordText(w.num, 2, b);
    return true;
  };
  const next = () => { const n = L[i + 1] || L[0]; qSel = n === w ? null : n.num; verifState = null; renderQuar(); gTop(); };
  $('qVerif').onclick = () => startVerif({ num: w.num, box: () => $('qVerifBox'), get: texts,
    set: (d, t) => { $('qMot' + d).value = t; }, refresh: () => { const m = $('qMarks'); if (m) m.innerHTML = marksHtml(byNum(w.num), true); } });
  $('qBack').onclick = () => { if (!save()) return; patchWord(w.num, x => { x.qt = 0; x.dt = 0; }); toast('↩ Mot réintégré : il sera de nouveau posé'); next(); };
  $('qKeep').onclick = () => { if (save()) next(); };
  $('qDel').onclick = () => { if (deleteWord(w.num)) next(); };
  box.querySelectorAll('.li').forEach(r => r.onclick = () => { qSel = +r.dataset.num; verifState = null; renderQuar(); gTop(); });
}
