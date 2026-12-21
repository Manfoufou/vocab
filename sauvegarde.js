'use strict';
/* =========================================================
   Sauvegarde complète dans un seul fichier : mots, statistiques, phrases d'exemple,
   rythme des mots, grammaire, historique et réglages.
   Le contenu est du JSON, mais l'extension est .txt : Android n'autorise pas le partage des .json.
   ========================================================= */
const BACKUP_APP = 'vocab-sauvegarde', BACKUP_FORMAT = 1;
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isDay = s => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s);
const int = v => Number.isFinite(+v) ? Math.trunc(+v) : 0;

function makeBackup(){
  let gram = {}; try { gram = JSON.parse(localStorage.getItem(LS_GRAM) || '{}'); } catch(e){}
  return JSON.stringify({ app: BACKUP_APP, format: BACKUP_FORMAT, date: today(), words, cfg, hist, gram });
}
// Relit une sauvegarde. Rend null si le texte n'en est pas une ; lève une erreur si elle est abîmée ou trop récente.
function readBackup(text){
  if (!/^\s*\{/.test(text)) return null;
  let j; try { j = JSON.parse(text); } catch(e){ throw new Error('Ce fichier de sauvegarde est incomplet ou abîmé.'); }
  if (!isObj(j) || j.app !== BACKUP_APP) throw new Error('Ce fichier n\'est pas une sauvegarde de Vocabulaire.');
  if (!(j.format <= BACKUP_FORMAT)) throw new Error('Cette sauvegarde vient d\'une version plus récente : mets d\'abord l\'application à jour.');
  if (!Array.isArray(j.words) || !j.words.every(isObj)) throw new Error('Ce fichier de sauvegarde est incomplet ou abîmé.');
  // chaque champ est contrôlé, pour ne jamais installer de données inutilisables
  const stats = (o, w, keys) => { for (const d of [1, 2]) for (const k of keys) if (w[k + d]) o[k + d] = k === 'e' ? Math.max(.5, Math.min(2, +w[k + d] || 1)) : int(w[k + d]); };
  const seen = new Set(); let max = j.words.reduce((m, w) => Math.max(m, int(w.num)), 0);
  const ws = j.words.map(w => {
    const o = {};
    for (const k of KEYS) o[k] = TEXT_KEYS.has(k) ? String(w[k] ?? '') : int(w[k]);
    for (const k of ['date1', 'date2', 'dateJ', 'dateSaisie']) if (!isDay(o[k])) o[k] = '01/01/2000';
    stats(o, w, ['e', 'h', 'r']);
    if (isObj(w.vf) && VF[w.vf.res] && isDay(w.vf.d)) o.vf = { res: w.vf.res, d: w.vf.d, t: String(w.vf.t || '') };
    if (w.dt) o.dt = 1;
    if (isDay(w.qt)) o.qt = w.qt;
    if (isObj(w.ex) && (w.ex[1] || w.ex[2])) o.ex = { 1: String(w.ex[1] || ''), 2: String(w.ex[2] || ''), src: w.ex.src === 'tatoeba' ? 'tatoeba' : 'moi', ...(w.ex.id ? { id: int(w.ex.id) } : {}) };
    while (seen.has(o.num)) o.num = ++max;               // numéro en double : on renumérote plutôt que de tout refuser
    seen.add(o.num); return o;
  });
  const c = {}, src = isObj(j.cfg) ? j.cfg : {};
  for (const k in DEFAULT_CFG){
    const def = DEFAULT_CFG[k], v = src[k];
    if (v === undefined) continue;
    if (def === null ? v === null || isDay(v) : Array.isArray(def) ? Array.isArray(v) : typeof v === typeof def) c[k] = v;
  }
  const h = {};
  for (const [k, v] of Object.entries(isObj(j.hist) ? j.hist : {})) if (/^\d{4}-\d\d-\d\d$/.test(k) && isObj(v)) h[k] = { q: int(v.q), ok: int(v.ok), k1: int(v.k1), k2: int(v.k2) };
  const g = {};
  for (const [k, v] of Object.entries(isObj(j.gram) ? j.gram : {})) if (isObj(v)){
    const o = {}; stats(o, v, ['total', 'ok', 'suite', 'obs', 'e', 'h', 'r']);
    for (const d of [1, 2]) o['date' + d] = isDay(v['date' + d]) ? v['date' + d] : '01/01/2000';
    g[k] = o;
  }
  return { date: isDay(j.date) ? j.date : '?', words: ws, cfg: c, hist: h, gram: g };
}
const nbEx = list => list.filter(w => w.ex).length;
function restoreBackup(b){
  if (!confirm(`Sauvegarde complète du ${b.date} :\n• ${b.words.length} mots, dont ${nbEx(b.words)} avec une phrase d'exemple\n• ${Object.keys(b.hist).length} jours d'exercice\n• ${Object.keys(b.gram).length} phrases de grammaire travaillées\n\n` +
    (words.length ? `Elle va REMPLACER tout ce qui est sur cet appareil (${words.length} mots, dont ${nbEx(words)} avec une phrase, et ta progression).\n\nContinuer ?` : 'La restaurer sur cet appareil ?'))) return false;
  const neuf = { [LS_WORDS]: b.words, [LS_CFG]: { ...DEFAULT_CFG, ...b.cfg }, [LS_HIST]: b.hist, [LS_GRAM]: b.gram };
  const avant = Object.keys(neuf).map(k => [k, localStorage.getItem(k)]);
  try { for (const k in neuf) localStorage.setItem(k, JSON.stringify(neuf[k])); }
  catch(e){                                              // plus de place : on remet tout comme avant
    for (const [k] of avant) localStorage.removeItem(k);
    for (const [k, v] of avant) if (v !== null) localStorage.setItem(k, v);
    alert('Restauration impossible, rien n\'a été changé : ' + e.message); return false;
  }
  load(); hist = b.hist; loadGram();
  cur = null; undoStack = []; cooldown = {}; todayDone.clear(); session = { q: 0, ok: 0, newKnown: 0 };
  gPlay = null; gView = { v: 'home' }; exState = null; verifState = null; editingNum = null;
  refreshHeader(); toast(`Sauvegarde restaurée : ${words.length} mots`);
  return true;
}
$('btnBackup').onclick = async () => {
  const d = new Date(), name = `vocab_sauvegarde_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.txt`;
  if (await sendFile(name, makeBackup(), 'Sauvegarde complète Vocabulaire')){ cfg.lastBackup = today(); saveCfg(); renderBase(); toast('Sauvegarde complète créée'); }
};
