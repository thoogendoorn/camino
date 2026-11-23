/* Camino — Flashcards.
   Three decks, all on the same spaced-repetition scheduler as the rest of the course:
   · Words: every word in the course (stages, decks, Living in Spain, frequent verbs, My words), in course order,
     until every one is known long-term. These are the same cards as the stage and deck words, so learning a word
     here counts everywhere.
   · Verb forms from your stages: the conjugated forms that the texts of your stages actually use (lee, fue, he comido…),
     taught as recognition cards with the sentence they appear in, so a form never surprises you in a lesson.
   · Conjugation: verb + tense + person → form, one table at a time, for the tenses you choose. */
(function (G) {
  'use strict';
  const { $, $$, esc, shuffle } = C;
  const F = G.FLASH = {};
  const S = () => C.S;
  const A = () => G.App;
  const V = () => G.Verbs;
  const DAY = 864e5;
  const KNOWN = 21; // stability in days that counts as "known long-term" (same as the Progress page)

  const opts = () => {
    const st = S().settings;
    st.fc = Object.assign({ wdir: 'es', wfilter: 'all', wlevel: 'course', wnew: 10, wmode: 'flip', gnew: 10, gmode: 'flip', gonly: false, vmode: 'type', vset: 'core', vnew: 2, vtenses: null }, st.fc || {});
    if (!Array.isArray(st.fc.vtenses) || !st.fc.vtenses.length) { const ok = V().TENSES.filter(t => C.tenseTaught(t.id)).map(t => t.id); st.fc.vtenses = ok.length ? ok.slice(0, 3) : ['pres']; }
    return st.fc;
  };
  const card = id => S().cards[id];
  const isDue = (id, now) => { const c = card(id); return !!c && c.due <= now; };
  const isKnown = id => { const c = card(id); return !!c && c.s >= KNOWN; };
  const counts = ids => { let n = 0, k = 0, d = 0; const now = Date.now(); ids.forEach(id => { const c = card(id); if (!c) return; n++; if (c.s >= KNOWN) k++; if (c.due <= now) d++; }); return { total: ids.length, started: n, known: k, due: d, fresh: ids.length - n }; };

  // ---------- tense and person labels ----------
  const TENSE = id => V().TENSES.find(t => t.id === id) || (id === 'ger' ? { es: 'Gerundio', en: 'Gerund (-ando/-iendo)', level: 'A2' } : id === 'part' ? { es: 'Participio', en: 'Past participle (-ado/-ido)', level: 'A2' } : { es: id, en: id });
  const IMPERS = ['', 'tú', 'usted', 'nosotros', 'vosotros', 'ustedes'];
  const persOf = (t, p) => p == null ? '' : /^imp(neg)?$/.test(t) ? IMPERS[p] : V().PERS[p];
  const tenseUnit = t => { const T = G.GRAM && G.GRAM.teach && G.GRAM.teach(); return T && T[t]; };
  const taughtNote = t => {
    if (t === 'ger' || t === 'part') return '';
    if (C.tenseTaught(t)) return '<span class="fc-ok">✓ taught</span>';
    const u = tenseUnit(t);
    return `<span class="fc-later">comes in ${u ? `<a href="#unit-${u.id}">stage ${u.n + 1}</a>` : 'a later stage'}</span>`;
  };

  // =====================================================================
  // 1. WORDS
  // =====================================================================
  let WORDS = null;
  const courseWords = () => {
    if (WORDS) return WORDS;
    const seen = new Set(), out = [];
    const add = ids => (ids || []).forEach(id => { if (C.ITEMS[id] && !seen.has(id)) { seen.add(id); out.push(id); } });
    C.LEVELS.forEach(l => {
      C.UNITS.filter(u => u.level === l.id).forEach(u => add(u.vids));
      (C.CULTURE || []).filter(m => m.level === l.id).forEach(m => add(m.vids));
      C.DECKS.filter(d => d.level === l.id).forEach(d => add(d.vids));
      if (C.VERBSRC && C.VERBSRC.level === l.id) add(C.VERBSRC.vids);
    });
    return (WORDS = out);
  };
  const isVerbWord = id => { const x = C.ITEMS[id]; if (!x) return false; const [es, en] = x.it; return /^[a-záéíóúüñ]*(ar|er|ir|ír)(se)?$/i.test(String(es).split(/[ ,/(]/)[0]) && /^to /i.test(String(en || '').trim()); };
  const wordLevel = id => { const x = C.ITEMS[id]; return (x && x.src && x.src.level) || 'A1'; };
  const allWords = () => { const my = (C.MY.vids || []).filter(id => C.ITEMS[id]); const set = new Set(my); return my.concat(courseWords().filter(id => !set.has(id))); };
  const wordPool = o => {
    let ids = allWords();
    if (o.wfilter === 'verbs') ids = ids.filter(isVerbWord);
    if (o.wlevel && o.wlevel !== 'course') ids = ids.filter(id => wordLevel(id) === o.wlevel);
    return ids;
  };
  const srcName = x => { const s = x.src; if (!s) return ''; if (s === C.MY) return 'My words'; if (s === C.VERBSRC) return 'Frequent verbs'; if (s.deck) return 'Deck · ' + s.title; if (s.culture) return 'Living in Spain · ' + s.title; return 'Stage ' + (s.n + 1) + ' · ' + s.title; };
  const highlight = (ex) => ex.target ? `${esc(ex.pre)}<b>${esc(ex.target)}</b>${esc(ex.post)}` : esc(ex.es);
  const WORD = {
    key: 'words',
    front(id, dir) {
      const x = C.ITEMS[id], [es, en] = x.it;
      if (dir === 'en') return `<p class="fc-k">How do you say…</p><p class="fc-big">${esc(en)}</p>${C.genderOf(es) ? '<p class="fc-hint">a noun: give the article too</p>' : isVerbWord(id) ? '<p class="fc-hint">a verb: give the infinitive</p>' : ''}`;
      return `<p class="fc-k">What does it mean?</p><p class="fc-big" lang="es">${esc(es)}</p>${say(es)}`;
    },
    back(id, dir) {
      const x = C.ITEMS[id], [es, en] = x.it, ex = C.exOf(x.it);
      return `${dir === 'en' ? `<p class="fc-big ans" lang="es">${esc(es)}</p>${say(es)}` : `<p class="fc-big ans">${esc(en)}</p>`}
        ${ex ? `<p class="fc-ex" lang="es">${highlight(ex)} ${say(ex.es, 'sentence')}</p>${ex.en ? `<p class="fc-ex-en">${esc(ex.en)}</p>` : ''}` : ''}
        ${isVerbWord(id) ? `<p class="fc-meta"><a href="#verbs" data-verb="${esc(String(es).split(/[ ,/(]/)[0])}">Conjugation table of ${esc(String(es).split(/[ ,/(]/)[0])}</a></p>` : ''}
        ${G.GRAM && G.GRAM.formNote ? `<p class="fc-meta">${G.GRAM.formNote(x.it)}</p>` : ''}
        <p class="fc-src">${esc(srcName(x))}</p>`;
    },
    answer(id, dir) { const x = C.ITEMS[id]; return dir === 'en' ? x.it[0] : x.it[1]; },
    label(id) { const x = C.ITEMS[id]; return `<b lang="es">${esc(x.it[0])}</b> = ${esc(x.it[1])}`; },
    speakText(id) { return C.ITEMS[id].it[0]; },
    quiz(id, dir) {
      const x = C.ITEMS[id], [es, en] = x.it, mine = enParts(en);
      if (dir === 'en') {
        const d = pickDistinct(nearWords(id), w => C.norm(C.ITEMS[w].it[0]), [es], 3, w => C.norm(C.ITEMS[w].it[1]) !== C.norm(en));
        return { ask: WORD.front(id, 'en'), typeLabel: 'Type the Spanish', lang: 'es',
          choices: shuffle([{ t: es, ok: true }].concat(d.map(w => ({ t: C.ITEMS[w].it[0] })))),
          check: v => { const r = C.check(v, C.expand(es)); return r.ok ? { g: r.close ? 2 : 3, msg: r.close ? r.note : '' } : { g: 1 }; } };
      }
      const d = pickDistinct(nearWords(id), w => C.norm(C.ITEMS[w].it[1]), [en], 3, w => !enParts(C.ITEMS[w].it[1]).some(p => mine.includes(p)));
      return { ask: `<p class="fc-k">What does it mean?</p><p class="fc-big" lang="es">${esc(es)}</p>${say(es)}`, typeLabel: 'Type the meaning in English', lang: 'en',
        choices: shuffle([{ t: en, ok: true }].concat(d.map(w => ({ t: C.ITEMS[w].it[1] })))),
        check: v => {
          const a = C.norm(v).replace(/^(to|a|an|the) /, '');
          if (!a) return { g: 1 };
          if (mine.includes(a)) return { g: 3 };
          if (mine.some(p => p.length >= 5 && C.lev(a, p) <= 1)) return { g: 2, msg: 'Almost: mind the spelling.' };
          if (a.length >= 3 && mine.some(p => (' ' + p + ' ').includes(' ' + a + ' '))) return { g: 2, msg: 'Part of it: the full meaning is above.' };
          return { g: 1, msg: 'If your answer means the same, choose Good below.' };
        } };
    }
  };

  // =====================================================================
  // 2. VERB FORMS FROM YOUR STAGES (recognition)
  // =====================================================================
  const SIMPLE = ['pres', 'indef', 'impf', 'fut', 'cond', 'imp', 'impneg', 'subj', 'impsubj'];
  const AUX = { pperf: ['he', 'has', 'ha', 'hemos', 'habéis', 'han'], plusc: ['había', 'habías', 'había', 'habíamos', 'habíais', 'habían'], futperf: ['habré', 'habrás', 'habrá', 'habremos', 'habréis', 'habrán'], condperf: ['habría', 'habrías', 'habría', 'habríamos', 'habríais', 'habrían'], pperfsubj: ['haya', 'hayas', 'haya', 'hayamos', 'hayáis', 'hayan'], pluscsubj: ['hubiera', 'hubieras', 'hubiera', 'hubiéramos', 'hubierais', 'hubieran'] };
  // words that look like verb forms but are almost always something else in these texts
  const STOP = new Set('como para sobre entre ante nada cada solo sola solos solas cerca bajo hasta mientras fin vale claro bueno buena buenos buenas hola río ríos centro plaza mesa mesas carta cartas doble fuera parte partes'.split(' '));
  // a word right after one of these is a noun, not a verb: el trabajo, mi casa, un vino, en casa
  const NOUNCTX = new Set('el la los las un una unos unas mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra este esta estos estas ese esa esos esas aquel aquella del al en de con sin buen buena mucho mucha muchos muchas poco poca otro otra cada buenos buenas primer primera'.split(' '));
  let REV = null, PART = null, VERBEN = null;
  const verbEn = inf => { if (!VERBEN) { VERBEN = {}; V().VERBS.forEach(([v, en]) => VERBEN[v] = en); Object.values(C.ITEMS).forEach(x => { if (x.t === 'v' && isVerbWord(x.id)) { const v = String(x.it[0]).split(/[ ,/(]/)[0]; if (!VERBEN[v]) VERBEN[v] = x.it[1]; } }); } return VERBEN[inf] || VERBEN[inf + 'se'] || VERBEN[inf.replace(/se$/, '')] || ''; };
  const buildRev = () => {
    if (REV) return;
    REV = {}; PART = {}; verbEn('ser');
    const infs = [...new Set(Object.keys(VERBEN).map(v => v.replace(/se$/, '')).filter(v => /(ar|er|ir|ír)$/.test(v)))], INF = new Set(infs);
    const add = (k, a) => { if (!k || k.includes(' ') || STOP.has(k) || INF.has(k)) return; const L = REV[k] = REV[k] || []; if (!L.some(x => x.inf === a.inf && x.t === a.t && x.p === a.p)) L.push(a); };
    for (const inf of infs) {
      for (const t of SIMPLE) { let f; try { f = V().conj(inf, t); } catch (e) { continue; } (f || []).forEach((x, p) => { if (x) add(C.norm(x).replace(/^no /, ''), { inf, t, p }); }); }
      try { add(C.norm(V().gerund(inf)), { inf, t: 'ger', p: null }); } catch (e) { }
      try { const pt = C.norm(V().participle(inf)); if (pt) PART[pt] = PART[pt] || inf; } catch (e) { }
    }
    REV.hay = [{ inf: 'haber', t: 'pres', p: 2 }];
  };
  const fkey = form => 'g:' + C.norm(form).replace(/ /g, '_');
  const FORMINFO = {};      // card id → { form, an: [{inf,t,p}], ex: {es, en}, unit }
  const UNITFORMS = {};     // unit id → [card ids] in order of first appearance
  const textsOf = u => {
    const out = [];
    u.vocab.forEach(v => { const e = C.exOf(v); if (e) out.push({ es: e.es, en: e.en }); });
    u.sentences.forEach(s => out.push({ es: s[0], en: s[1] || '' }));
    u.drills.forEach(d => out.push({ es: String(d[0]).replace(/_{2,}/, String(d[1]).split('|')[0]).replace(/\s*\([^)]*\)\s*$/, ''), en: d[2] || '' }));
    u.readings.forEach(r => String(r.x || '').split(/(?<=[.!?…])\s+|\n+/).forEach(s => { if (s.trim()) out.push({ es: s.trim(), en: '' }); }));
    return out;
  };
  const unitForms = u => {
    if (UNITFORMS[u.id]) return UNITFORMS[u.id];
    buildRev();
    const ids = [];
    textsOf(u).forEach(tx => {
      const toks = String(tx.es).split(/\s+/).map(w => C.norm(w)).filter(Boolean);
      toks.forEach((tk, i) => {
        let form = null, an = null;
        // compound tenses: a form of haber + a participle
        for (const t in AUX) { const p = AUX[t].indexOf(tk); if (p >= 0 && toks[i + 1] && PART[toks[i + 1]]) { form = tk + ' ' + toks[i + 1]; an = [{ inf: PART[toks[i + 1]], t, p }]; if (t === 'pperf' || t === 'plusc') break; } }
        if (!form && i > 0 && Object.values(AUX).some(a => a.includes(toks[i - 1])) && PART[tk]) return; // the participle half of a compound form
        if (!form && REV[tk] && !(i > 0 && NOUNCTX.has(toks[i - 1]))) { form = tk; an = REV[tk]; }
        if (!form) return;
        const id = fkey(form);
        if (!FORMINFO[id]) FORMINFO[id] = { form, an, ex: tx, unit: u };
        else if (!FORMINFO[id].ex.en && tx.en) FORMINFO[id].ex = tx;
        if (!ids.includes(id)) ids.push(id);
      });
    });
    return (UNITFORMS[u.id] = ids);
  };
  const formUnits = () => { const cur = C.currentUnit(); return C.UNITS.filter(u => u.n <= cur.n + 1 || C.isDone(u.id) || (C.S.units[u.id] && Object.keys(C.S.units[u.id].steps || {}).length)); };
  const isUntaught = id => { const fi = FORMINFO[id]; return !!fi && !fi.an.some(a => a.t === 'ger' || C.tenseTaught(a.t)); };
  const formPool = (o, onlyUnit) => {
    const seen = new Set(), out = [];
    (onlyUnit ? [onlyUnit] : formUnits()).forEach(u => unitForms(u).forEach(id => { if (!seen.has(id)) { seen.add(id); out.push(id); } }));
    return o && o.gonly ? out.filter(isUntaught) : out;
  };
  const markForm = (sent, form) => {
    const words = String(sent).split(/(\s+)/), f = form.split(' ');
    for (let i = 0; i < words.length; i++) {
      if (C.norm(words[i]) === f[0] && (f.length === 1 || C.norm(words[i + 2] || '') === f[1])) {
        const end = f.length === 1 ? i : i + 2;
        return esc(words.slice(0, i).join('')) + '<b>' + esc(words.slice(i, end + 1).join('')) + '</b>' + esc(words.slice(end + 1).join(''));
      }
    }
    return esc(sent);
  };
  const FORM = {
    key: 'forms',
    front(id) {
      const fi = FORMINFO[id];
      return `<p class="fc-k">Which verb, which form?</p><p class="fc-big" lang="es">${esc(fi.form)}</p><p class="fc-ex" lang="es">${markForm(fi.ex.es, fi.form)} ${say(fi.ex.es, 'sentence')}</p>`;
    },
    back(id) {
      const fi = FORMINFO[id], by = {};
      fi.an.forEach(a => (by[a.inf] = by[a.inf] || []).push(a));
      return `<p class="fc-big ans" lang="es">${esc(fi.form)}</p>
        ${Object.keys(by).map(inf => `<div class="fc-an"><p><b lang="es">${esc(inf)}</b> <span class="muted">${esc(verbEn(inf))}</span></p><ul>${by[inf].slice(0, 4).map(a => `<li>${esc(TENSE(a.t).es)}${a.p != null ? ' · <b>' + esc(persOf(a.t, a.p)) + '</b>' : ''} <small class="muted">${esc(TENSE(a.t).en)}</small> ${taughtNote(a.t)}</li>`).join('')}</ul></div>`).join('')}
        ${fi.ex.en ? `<p class="fc-ex-en">${esc(fi.ex.en)}</p>` : ''}
        ${isUntaught(id) ? '<p class="fc-meta">You meet this form before its grammar stage: for now, just recognise it. The full rule comes later.</p>' : ''}
        <p class="fc-src">Stage ${fi.unit.n + 1} · ${esc(fi.unit.title)}</p>`;
    },
    answer(id) { const fi = FORMINFO[id]; return fi.an.map(a => a.inf).filter((v, i, x) => x.indexOf(v) === i).join(' / '); },
    label(id) { const fi = FORMINFO[id]; return `<b lang="es">${esc(fi.form)}</b> = ${esc(anLabel(fi.an[0]))}`; },
    speakText(id) { return FORMINFO[id].form; },
    quiz(id, dir, kind) {
      const fi = FORMINFO[id], right = fi.an[0], infs = fi.an.map(a => a.inf).filter((v, i, x) => x.indexOf(v) === i);
      const ask = FORM.front(id);
      if (kind === 'type') return { ask: ask.replace('Which verb, which form?', 'Which verb is this a form of?'), typeLabel: 'Type the infinitive (e.g. leer)', lang: 'es',
        check: v => { const a = C.norm(v); if (infs.includes(a)) return { g: 3 }; if (infs.some(i => C.deacc(i) === C.deacc(a))) return { g: 2, msg: 'Mind the accent.' }; return { g: 1 }; } };
      // options: the right reading + other forms of the same verb (same tense first), then other verbs
      const own = new Set(fi.an.map(a => a.inf + a.t + a.p)), cands = [];
      const ts = [right.t].concat(SIMPLE.filter(t => t !== right.t));
      ts.forEach(t => { if (t === 'ger') return; forms(right.inf, t).forEach((f, p) => { if (f && C.norm(f).replace(/^no /, '') !== C.norm(fi.form) && !own.has(right.inf + t + p)) cands.push({ inf: right.inf, t, p }); }); });
      const sameT = shuffle(cands.filter(c => c.t === right.t)).slice(0, 2), other = shuffle(cands.filter(c => c.t !== right.t));
      let d = sameT.concat(other).slice(0, 3);
      if (d.length < 3) { const pool = shuffle(formPool(null)).filter(k => k !== id && FORMINFO[k]); for (const k of pool) { const a = FORMINFO[k].an[0]; if (!own.has(a.inf + a.t + a.p) && !d.some(x => anLabel(x) === anLabel(a))) d.push(a); if (d.length >= 3) break; } }
      return { ask, choices: shuffle([{ t: anLabel(right), ok: true }].concat(d.map(a => ({ t: anLabel(a) })))) };
    }
  };
  function anLabel(a) { return a.inf + ' · ' + TENSE(a.t).es.toLowerCase() + (a.p != null ? ' · ' + persOf(a.t, a.p) : ''); }

  // =====================================================================
  // 3. CONJUGATION (production)
  // =====================================================================
  const IRR = 'ser estar ir tener hacer poder decir ver dar saber querer poner venir salir pensar volver pedir dormir conocer seguir jugar empezar sentir traer conducir oír leer construir elegir preferir morir caber haber andar'.split(' ');
  const conjVerbs = set => { let v = V().VERBS.map(x => x[0]); if (set === 'core') v = v.slice(0, 40); else if (set === 'irr') v = v.filter(x => IRR.includes(x)); return v; };
  const cid = (inf, t, p) => 'f:' + inf + '.' + t + '.' + p;
  const parseC = id => { const [inf, t, p] = id.slice(2).split('.'); return { inf, t, p: +p }; };
  const CONJ = {};
  const forms = (inf, t) => { const k = inf + '.' + t; if (!CONJ[k]) { try { CONJ[k] = V().conj(inf, t) || []; } catch (e) { CONJ[k] = []; } } return CONJ[k]; };
  const paradigm = (inf, t) => forms(inf, t).map((f, p) => f ? cid(inf, t, p) : null).filter(Boolean);
  const conjPool = o => { const out = []; conjVerbs(o.vset).forEach(v => o.vtenses.forEach(t => paradigm(v, t).forEach(id => out.push(id)))); return out; };
  const tableHtml = (inf, t, hi) => `<table class="conj fc-table"><tbody>${forms(inf, t).map((f, p) => f ? `<tr class="${p === hi ? 'hi' : ''}"><th>${esc(persOf(t, p))}</th><td lang="es">${esc(f)}</td></tr>` : '').join('')}</tbody></table>`;
  const CONJD = {
    key: 'conj',
    front(id) {
      const { inf, t, p } = parseC(id), T = TENSE(t);
      return `<p class="fc-k">${esc(T.es)} <small class="muted">${esc(T.en)}</small></p><p class="fc-big" lang="es">${esc(inf)}</p><p class="fc-hint">${esc(verbEn(inf))}</p><p class="fc-pers" lang="es">${esc(persOf(t, p))} <span class="fc-blank">…</span></p>`;
    },
    back(id) {
      const { inf, t, p } = parseC(id);
      return `<p class="fc-big ans" lang="es">${esc(forms(inf, t)[p])}</p>${say(forms(inf, t)[p])}${tableHtml(inf, t, p)}${C.tenseTaught(t) ? '' : `<p class="fc-meta">This tense isn't in your stages yet: <a href="#grammar">how it works</a>.</p>`}`;
    },
    answer(id) { const { inf, t, p } = parseC(id); return forms(inf, t)[p]; },
    label(id) { const { inf, t, p } = parseC(id); return `${esc(inf)} · ${esc(TENSE(t).es.toLowerCase())} · ${esc(persOf(t, p))} = <b lang="es">${esc(forms(inf, t)[p])}</b>`; },
    speakText(id) { return CONJD.answer(id); },
    quiz(id) {
      const { inf, t, p } = parseC(id), ans = forms(inf, t)[p], key = x => C.norm(x);
      const cands = forms(inf, t).filter((f, q) => f && q !== p).concat(SIMPLE.filter(x => x !== t).map(x => forms(inf, x)[p]).filter(Boolean));
      const d = pickDistinct(shuffle(cands.slice(0, 5)).concat(shuffle(cands.slice(5))), key, [ans], 3);
      return { ask: CONJD.front(id), typeLabel: 'Type the form', lang: 'es',
        choices: shuffle([{ t: ans, ok: true }].concat(d.map(f => ({ t: f })))),
        check: v => { const a = C.norm(v), b = C.norm(ans); if (a === b) return { g: 3 }; if (a && C.deacc(a) === C.deacc(b)) return { g: 2, msg: 'Almost: mind the accent.' }; return { g: 1 }; } };
    }
  };

  // =====================================================================
  // quiz helpers: distractors that are plausible, never a second right answer
  // =====================================================================
  const MODES = [['flip', 'Flip the card'], ['mc', 'Quiz: multiple choice'], ['type', 'Quiz: type the answer'], ['mix', 'Quiz: mixed (choice first, typing later)']];
  const MODEKEY = { words: 'wmode', forms: 'gmode', conj: 'vmode' };
  const wclass = id => isVerbWord(id) ? 'v' : C.genderOf(C.ITEMS[id].it[0]) ? 'n' : 'o';
  function enParts(en) { return String(en || '').replace(/\([^)]*\)/g, ' ').split(/[,;\/]| or /).map(p => C.norm(p).replace(/^(to|a|an|the) /, '').trim()).filter(Boolean); }
  function nearWords(id) { const list = allWords(), i = Math.max(0, list.indexOf(id)), cls = wclass(id); return shuffle(list.slice(Math.max(0, i - 300), i + 300)).filter(x => x !== id && wclass(x) === cls); }
  function pickDistinct(cands, key, avoid, n, ok = () => true) { const seen = new Set(avoid.map(a => C.norm(a))), out = []; for (const c of cands) { const k = key(c); if (!k || seen.has(k) || !ok(c)) continue; seen.add(k); out.push(c); if (out.length >= n) break; } return out; }

  // =====================================================================
  // shared bits
  // =====================================================================
  const say = (text, what = 'word') => C.canSpeak() ? `<button class="btn small ghost fc-say" type="button" data-say="${esc(text)}" aria-label="Listen to the ${what}">🔊</button>` : '';
  const DECKS = { words: WORD, forms: FORM, conj: CONJD };
  const dueOf = (prefix, filter) => { const now = Date.now(); return Object.keys(S().cards).filter(id => id.startsWith(prefix) && S().cards[id].due <= now && (!filter || filter(id))).sort((a, b) => S().cards[a].due - S().cards[b].due); };
  const dueWords = o => { const pool = o.wfilter === 'verbs' || o.wlevel !== 'course' ? new Set(wordPool(o)) : null; return dueOf('v:', id => C.ITEMS[id] && (!pool || pool.has(id))); };
  const dueForms = () => { formUnits().forEach(unitForms); return dueOf('g:', id => !!FORMINFO[id]); };
  const dueConj = () => dueOf('f:', id => { const { inf, t, p } = parseC(id); return !!forms(inf, t)[p]; });

  // =====================================================================
  // the page
  // =====================================================================
  const bar = (k, s, t) => `<div class="lvbar two" title="${k} known, ${s - k} learning, ${t - s} new"><i style="width:${100 * k / Math.max(1, t)}%"></i><i class="lt" style="width:${100 * (s - k) / Math.max(1, t)}%"></i></div>`;
  const sel = (id, val, list, label) => `<label class="fc-opt"><span>${label}</span><select id="${id}">${list.map(([v, l]) => `<option value="${v}" ${String(val) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  F.summary = () => {
    const o = opts();
    const w = counts(allWords()), fp = formPool(o), f = counts(fp), cp = conjPool(o), c = counts(cp);
    return { o, w, f, c, dw: dueWords(o).length, df: dueForms().length, dc: dueConj().length, nforms: fp.length };
  };
  F.view = () => {
    session = null;
    const { o, w, f, c, dw, df, dc } = F.summary();
    const newLeft = Math.max(0, (S().settings.newPerDay || 30) - C.newToday());
    const lv = C.currentLevel();
    const cur = C.currentUnit(), cf = unitForms(cur), cfNew = cf.filter(id => !card(id)).length;
    return `<section class="band"><h1>Tarjetas</h1><p class="lead">Flashcards for every word in the course and for the verb forms you meet, on the same spaced-repetition schedule as your reviews. A little every day beats a lot once a week.</p>
      <div class="kpis"><div><b>${C.fmtN(w.known)}</b><span>of ${C.fmtN(w.total)} words known long-term</span></div><div><b>${dw + df + dc}</b><span>cards due now</span></div><div><b>${C.newToday()}<small>/${S().settings.newPerDay || 30}</small></b><span>new words today</span></div><div><b>${f.known + c.known}</b><span>verb forms known long-term</span></div></div>
      ${cfNew ? `<p class="note">Your current stage, <b>${esc(cur.title)}</b>, uses <b>${cf.length}</b> verb forms (${cfNew} not practised yet). <button class="btn small" data-fcunit="${cur.id}">Practise them before the lesson</button></p>` : ''}
      <div class="fc-decks">
      <div class="panel fc-deck"><h2>Palabras <small class="muted">every word in the course</small></h2>
        <p>${C.fmtN(w.started)} started · <b>${C.fmtN(w.known)}</b> known long-term · ${C.fmtN(w.fresh)} still new. Verbs are included: ${C.fmtN(allWords().filter(isVerbWord).length)} of them.</p>
        ${bar(w.known, w.started, w.total)}
        <div class="fc-opts">${sel('fwdir', o.wdir, [['es', 'Spanish → English'], ['en', 'English → Spanish'], ['mix', 'Mixed']], 'Direction')}
          ${sel('fwfilter', o.wfilter, [['all', 'All words'], ['verbs', 'Only verbs']], 'Words')}
          ${sel('fwlevel', o.wlevel, [['course', 'Course order (recommended)']].concat(C.LEVELS.map(l => [l.id, l.id + ' · ' + l.name + (C.lvIdx(l.id) > C.lvIdx(lv) ? ' (ahead)' : '')])), 'Order')}
          ${sel('fwnew', o.wnew, [[0, 'No new cards'], [5, '5 new'], [10, '10 new'], [20, '20 new'], [30, '30 new']], 'New per session')}
          ${sel('fwmode', o.wmode, MODES, 'Answer by')}</div>
        <p class="muted small">${dw} due. New words left today: ${newLeft} of your daily target (change it in <a href="#prefs">Settings</a>). These are the same cards as in your stages and decks.</p>
        <div class="row wrap"><button class="btn primary" data-fcgo="words">${dw ? `Study ${dw > 100 ? 100 : dw} due` + (o.wnew ? ` + ${o.wnew} new` : '') : o.wnew ? `Learn ${o.wnew} new words` : 'Nothing due'}</button>${w.started ? '<button class="btn" data-fcweak="words">20 weakest</button>' : ''}${quizBtn('words', w.started)}</div></div>

      <div class="panel fc-deck"><h2>Formas de tus etapas <small class="muted">verb forms you will meet</small></h2>
        <p>The conjugated forms used in the texts of the stages you have reached and the next one: <b>${f.total}</b> forms, ${f.started} started, <b>${f.known}</b> known long-term. You see each form in its sentence and learn which verb and which tense it is, even before the grammar stage.</p>
        ${bar(f.known, f.started, f.total)}
        <div class="fc-opts">${sel('fgnew', o.gnew, [[0, 'No new cards'], [5, '5 new'], [10, '10 new'], [20, '20 new']], 'New per session')}
          ${sel('fgmode', o.gmode, MODES, 'Answer by')}
          <label class="fc-opt chk"><input type="checkbox" id="fgonly" ${o.gonly ? 'checked' : ''}> <span>Only forms of tenses I haven't been taught yet</span></label></div>
        <div class="row wrap"><button class="btn primary" data-fcgo="forms">${df ? `Study ${df} due` + (o.gnew ? ` + ${o.gnew} new` : '') : o.gnew && f.fresh ? `Learn ${Math.min(o.gnew, f.fresh)} new forms` : 'Nothing due'}</button>${quizBtn('forms', f.started)}</div></div>

      <div class="panel fc-deck"><h2>Conjugación <small class="muted">verb + person → form</small></h2>
        <p>One table at a time: you first see the whole table, then recall each person. ${c.total} cards in the tenses and verbs you chose, ${c.started} started, <b>${c.known}</b> known long-term.</p>
        ${bar(c.known, c.started, c.total)}
        <div class="chips" id="fvt">${V().TENSES.map(t => { const ok = C.tenseTaught(t.id); return `<label class="chip ${ok ? '' : 'later'}" title="${ok ? 'You have met this tense' : 'Not in your stages yet: the cards show the table first'}"><input type="checkbox" value="${t.id}" ${o.vtenses.includes(t.id) ? 'checked' : ''}> ${esc(t.es)} <small>${ok ? '✓' : t.level}</small></label>`; }).join('')}</div>
        <div class="fc-opts">${sel('fvset', o.vset, [['core', 'Top 40 verbs'], ['irr', 'Irregular verbs'], ['all', 'All ' + V().VERBS.length + ' verbs']], 'Verbs')}
          ${sel('fvmode', o.vmode, MODES, 'Answer by')}
          ${sel('fvnew', o.vnew, [[0, 'No new tables'], [1, '1 new table'], [2, '2 new tables'], [3, '3 new tables'], [5, '5 new tables']], 'New per session')}</div>
        <div class="row wrap"><button class="btn primary" data-fcgo="conj">${dc ? `Study ${dc} due` + (o.vnew ? ` + ${o.vnew} new table${o.vnew > 1 ? 's' : ''}` : '') : o.vnew ? `Learn ${o.vnew} new table${o.vnew > 1 ? 's' : ''}` : 'Nothing due'}</button>${quizBtn('conj', c.started)}</div>
        ${tenseProgress(o)}</div>
    </div></section>
    <section class="band"><h2>How to use them</h2><ul class="fc-how">
      <li><b>Flip, then be honest.</b> Say or type the answer before you turn the card. <b>Again</b> = you didn't know it (it comes back in this session), <b>Hard</b> = slow or almost, <b>Good</b> = you knew it, <b>Easy</b> = instantly.</li>
      <li><b>Or let it quiz you.</b> Set <i>Answer by</i> to multiple choice, typing, or mixed (choice while a card is young, typing once you know it better). The app checks your answer and suggests the grade; press Enter to accept it or pick another, for example when your typed answer is a correct synonym. New cards are shown once to study before they are asked.</li>
      <li><b>Quiz me</b> tests 20 cards you have already studied, at random, and gives you a score and a list of what to look at again.</li>
      <li><b>Keys:</b> space or Enter turns the card; 1–4 choose an option or grade; P plays the audio.</li>
      <li><b>Early on,</b> do <i>Formas de tus etapas</i> before each new stage: the forms in its texts stop being a surprise.</li>
      <li><b>Every day,</b> clear what's due first, then add new cards. The words here are the same cards as in your stages and decks, so they also show up in Repaso.</li></ul></section>`;
  };
  const quizBtn = (deck, n) => `<button class="btn" data-fcquiz="${deck}" ${n >= 4 ? '' : 'disabled title="Study at least 4 cards first"'}>Quiz me${n >= 4 ? ` on ${Math.min(20, n)}` : ''}</button>`;
  const tenseProgress = o => {
    const rows = o.vtenses.map(t => { const ids = []; conjVerbs(o.vset).forEach(v => paradigm(v, t).forEach(id => ids.push(id))); const k = counts(ids); return `<div class="lvrow fc-tr"><b>${esc(TENSE(t).es)}</b><span></span>${bar(k.known, k.started, k.total)}<small>${k.known}/${k.total}</small></div>`; });
    return rows.length ? `<div class="levels fc-tp">${rows.join('')}</div>` : '';
  };

  F.bind = () => {
    const o = opts(), save = () => { C.save(); };
    const on = (id, k, num) => { const el = $('#' + id); if (el) el.onchange = () => { o[k] = num ? +el.value : el.value; save(); A().render(); }; };
    on('fwdir', 'wdir'); on('fwfilter', 'wfilter'); on('fwlevel', 'wlevel'); on('fwnew', 'wnew', 1); on('fgnew', 'gnew', 1); on('fvset', 'vset'); on('fvmode', 'vmode'); on('fvnew', 'vnew', 1); on('fwmode', 'wmode'); on('fgmode', 'gmode');
    $$('[data-fcquiz]').forEach(b => b.onclick = () => F.quiz(b.dataset.fcquiz));
    const go = $('#fgonly'); if (go) go.onchange = () => { o.gonly = go.checked; save(); A().render(); };
    $$('#fvt input').forEach(i => i.onchange = () => { const t = $$('#fvt input:checked').map(x => x.value); if (!t.length) { i.checked = true; C.toast('Keep at least one tense.'); return; } o.vtenses = V().TENSES.map(x => x.id).filter(x => t.includes(x)); save(); A().render(); });
    $$('[data-fcgo]').forEach(b => b.onclick = () => F.start(b.dataset.fcgo));
    $$('[data-fcweak]').forEach(b => b.onclick = () => { const ids = allWords().filter(card).sort((a, b) => C.retrievability(card(a)) - C.retrievability(card(b))).slice(0, 20); run('words', shuffle(ids), 'Weakest 20 words'); });
    $$('[data-fcunit]').forEach(b => b.onclick = () => F.startUnit(b.dataset.fcunit));
    bindSay($('#main'));
  };
  const bindSay = root => $$('[data-say]', root).forEach(b => b.onclick = e => { e.stopPropagation(); C.speak(b.dataset.say); });

  // =====================================================================
  // sessions
  // =====================================================================
  let session = null;
  F.busy = () => !!session && (location.hash || '').slice(1) === 'cards';
  // put new cards between due cards: two due, one new
  const mix = (due, fresh) => { const out = []; let i = 0, j = 0; while (i < due.length || j < fresh.length) { if (i < due.length) out.push(due[i++]); if (i < due.length) out.push(due[i++]); if (j < fresh.length) out.push(fresh[j++]); } return out; };
  F.start = deck => {
    const o = opts();
    if (deck === 'words') {
      const due = dueWords(o).slice(0, 100);
      const fresh = o.wnew ? wordPool(o).filter(id => !card(id)).slice(0, o.wnew) : [];
      if (!due.length && !fresh.length) { C.toast(o.wfilter === 'verbs' ? 'No verbs due and none new left.' : 'Nothing due and no new words left.'); return; }
      return run('words', mix(due, fresh), 'Palabras');
    }
    if (deck === 'forms') {
      const due = dueForms().slice(0, 100);
      const fresh = o.gnew ? formPool(o).filter(id => !card(id)).slice(0, o.gnew) : [];
      if (!due.length && !fresh.length) { C.toast('Nothing due and no new forms in the stages you have reached.'); return; }
      return run('forms', mix(due, fresh), 'Formas de tus etapas');
    }
    if (deck === 'conj') {
      const due = dueConj().slice(0, 100), items = [];
      const tables = [];
      if (o.vnew) for (const v of conjVerbs(o.vset)) { for (const t of o.vtenses) { const ids = paradigm(v, t); if (ids.length && ids.some(id => !card(id))) tables.push({ v, t, ids: ids.filter(id => !card(id)) }); if (tables.length >= o.vnew) break; } if (tables.length >= o.vnew) break; }
      if (!due.length && !tables.length) { C.toast('Nothing due and no new tables in these tenses.'); return; }
      tables.forEach(tb => { items.push({ intro: true, v: tb.v, t: tb.t }); shuffle(tb.ids).forEach(id => items.push(id)); });
      return run('conj', due.concat(items), 'Conjugación');
    }
  };
  F.startUnit = uid => {
    const u = C.UNIT[uid]; if (!u) return;
    const ids = unitForms(u), fresh = ids.filter(id => !card(id)), due = ids.filter(id => isDue(id, Date.now()));
    const pick = due.concat(fresh.slice(0, Math.max(10, 20 - due.length)));
    if (!pick.length) { C.toast('No verb forms to practise in this stage.'); return; }
    if (location.hash.slice(1) !== 'cards') { pendingStart = () => run('forms', pick, 'Verb forms · stage ' + (u.n + 1)); location.hash = 'cards'; return; }
    run('forms', pick, 'Verb forms · stage ' + (u.n + 1));
  };
  let pendingStart = null;
  F.afterRender = () => { if (pendingStart) { const f = pendingStart; pendingStart = null; f(); } };

  const run = (deck, items, title, force) => {
    session = { deck, title, force: force || null, q: items.slice(), i: 0, seen: 0, fresh: 0, again: 0, ok: 0, tries: {}, studied: {}, scored: {}, qn: 0, qok: 0, missed: [], flipped: false, typed: null };
    window.scrollTo(0, 0);
    show();
  };
  const dirFor = id => { const d = opts().wdir; return d === 'mix' ? (parseInt(id.slice(-3), 36) % 2 ? 'en' : 'es') : d; };
  // flip, mc or type for this card; "mixed" asks multiple choice while a card is young and typing once it is stronger
  const modeFor = it => {
    let m = session.force || opts()[MODEKEY[session.deck]] || 'flip';
    if (m === 'mix') { const c = card(it); m = !c || c.s < 4 ? 'mc' : 'type'; }
    return m;
  };

  function show() {
    const main = $('#main'), s = session; if (!s) return;
    if (s.i >= s.q.length) return finish();
    const it = s.q[s.i];
    const score = s.qn ? `<span class="fc-score" title="Quiz answers right the first time">✓ ${s.qok}/${s.qn}</span>` : '';
    const prog = `<div class="fc-top"><button class="btn small ghost" id="fcx">✕ Stop</button><span class="fc-t">${esc(s.title)}</span>${score}<span class="fc-n">${s.i + 1} / ${s.q.length}</span></div><div class="fc-prog"><i style="width:${100 * s.i / s.q.length}%"></i></div>`;
    if (it && it.intro) {
      const T = TENSE(it.t);
      main.innerHTML = `<section class="band fc-run">${prog}<div class="fc-card intro"><p class="fc-k">New table · ${esc(T.es)} <small class="muted">${esc(T.en)}</small></p><p class="fc-big" lang="es">${esc(it.v)}</p><p class="fc-hint">${esc(verbEn(it.v))}</p>${tableHtml(it.v, it.t, -1)}${say(forms(it.v, it.t).filter(Boolean).join(', '), 'table')}
        ${C.tenseTaught(it.t) ? '' : `<p class="fc-meta">You haven't met this tense in your stages yet. <a href="#grammar">How it works</a>.</p>`}<p class="muted">Read the table out loud once. The next cards ask for each person.</p></div>
        <div class="row fc-actions"><button class="btn primary" id="fcnext">Got it, test me</button></div></section>`;
      $('#fcnext').onclick = () => { paradigm(it.v, it.t).forEach(id => s.studied[id] = 1); s.i++; show(); };
      $('#fcx').onclick = finish; bindSay(main); $('#fcnext').focus();
      return;
    }
    const D = DECKS[s.deck], dir = s.deck === 'words' ? dirFor(it) : null, isNew = !card(it); let mode = modeFor(it);
    s.flipped = false; s.typed = null; s.mode = mode; s.answered = false;
    // a card you have never seen is shown once to study before the quiz asks it
    if (mode !== 'flip' && isNew && !s.studied[it]) {
      main.innerHTML = `<section class="band fc-run">${prog}<div class="fc-card study"><span class="fc-new">new</span><p class="fc-k">Study this card · the quiz asks it in a moment</p><div class="fc-front">${D.front(it, s.deck === 'words' ? 'es' : dir)}</div><div class="fc-back">${D.back(it, s.deck === 'words' ? 'es' : dir)}</div></div>
        <div class="row fc-actions"><button class="btn primary" id="fcstudy">Got it <small>(Enter)</small></button></div></section>`;
      bindSay(main); $('#fcx').onclick = finish;
      const b = $('#fcstudy'); b.focus();
      b.onclick = () => { s.studied[it] = 1; s.q.splice(Math.min(s.q.length, s.i + 3), 0, it); s.q.splice(s.i, 1); show(); };
      if (S().settings.autoplay && s.deck !== 'forms') C.speak(D.speakText(it));
      return;
    }
    let Q = mode === 'flip' ? null : D.quiz(it, dir, mode);
    if (Q && mode === 'mc' && !(Q.choices && Q.choices.length >= 2)) { mode = 'type'; s.mode = 'type'; Q = D.quiz(it, dir, 'type'); }
    main.innerHTML = `<section class="band fc-run">${prog}
      <div class="fc-card ${mode !== 'flip' ? 'quiz' : ''}" id="fccard" tabindex="0" ${mode === 'flip' ? 'role="button" aria-label="Card: press space to turn"' : ''}>${isNew && !s.studied[it] ? '<span class="fc-new">new</span>' : ''}<div class="fc-front">${Q ? Q.ask : D.front(it, dir)}</div><div class="fc-back" id="fcback" hidden></div></div>
      ${mode === 'type' ? `<form class="row fc-type" id="fctype"><input id="fcin" lang="${Q.lang || 'es'}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(Q.typeLabel)}" aria-label="${esc(Q.typeLabel)}"><button class="btn primary">Check</button></form><p class="muted small fc-skip"><button class="btn small ghost" id="fcdunno" type="button">I don't know</button></p>` : ''}
      ${mode === 'mc' ? `<div class="fc-mc" id="fcmc">${Q.choices.map((c, i) => `<button class="btn fc-ch" data-ch="${i}" type="button"><span class="fc-chn">${i + 1}</span><span ${Q.lang ? `lang="${Q.lang}"` : ''}>${esc(c.t)}</span></button>`).join('')}</div>` : ''}
      <div class="row fc-actions" id="fcact">${mode === 'flip' ? '<button class="btn primary" id="fcflip">Show answer <small>(space)</small></button>' : ''}</div></section>`;
    $('#fcx').onclick = finish;
    bindSay(main);
    const record = ok => { s.answered = true; if (!s.scored[it]) { s.scored[it] = 1; s.qn++; if (ok) s.qok++; else s.missed.push(it); } };
    const flip = suggest => {
      if (s.flipped) return; s.flipped = true;
      const back = $('#fcback'); back.innerHTML = (s.typed || '') + D.back(it, dir); back.hidden = false; bindSay(back);
      $$('a[data-verb]', back).forEach(a => a.onclick = () => { if (G.App.showVerb) G.App.showVerb(a.dataset.verb); });
      const pv = C.preview(it), L = ['Again', 'Hard', 'Good', 'Easy'];
      $('#fcact').innerHTML = (suggest ? '<p class="fc-sug muted small">Suggested grade is marked: press Enter to accept, or pick another.</p>' : '') + L.map((l, g) => `<button class="btn fc-g g${g + 1} ${suggest === g + 1 ? 'sug' : ''}" data-g="${g + 1}"><b>${l}</b><small>${C.fmtIvl(pv[g])}</small></button>`).join('');
      $$('[data-g]').forEach(b => b.onclick = () => grade(+b.dataset.g));
      if (S().settings.autoplay && s.deck !== 'forms' && dir !== 'es') C.speak(D.speakText(it));
      const sb = suggest ? $(`[data-g="${suggest}"]`) : $('[data-g="3"]'); if (sb) sb.focus();
    };
    s.flip = flip;
    if (mode === 'type') {
      const inp = $('#fcin'); inp.focus();
      const submit = val => {
        if (s.flipped) return;
        const r = val ? Q.check(val) : { g: 1 }, ok = r.g >= 2;
        s.typed = `<p class="fc-res ${r.g === 3 ? 'ok' : r.g === 2 ? 'half' : 'bad'}">${r.g === 3 ? '✓ Correct' : r.g === 2 ? '≈ Nearly' : val ? '✗ Not quite' : '✗ No answer'}${val ? ` · you wrote <b ${Q.lang ? `lang="${Q.lang}"` : ''}>${esc(val)}</b>` : ''}${r.msg ? ` <span class="muted">${esc(r.msg)}</span>` : ''}</p>`;
        inp.disabled = true; const sk = $('#fcdunno'); if (sk) sk.disabled = true; record(ok); flip(r.g);
      };
      $('#fctype').onsubmit = e => { e.preventDefault(); submit(inp.value.trim()); };
      $('#fcdunno').onclick = () => submit('');
    } else if (mode === 'mc') {
      const choose = i => {
        if (s.answered) return;
        const c = Q.choices[i]; if (!c) return;
        $$('.fc-ch').forEach((b, j) => { b.disabled = true; if (Q.choices[j].ok) b.classList.add('right'); else if (j === i) b.classList.add('wrong'); });
        s.typed = `<p class="fc-res ${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓ Correct' : '✗ Not this one: the right answer is marked'}</p>`;
        record(!!c.ok); flip(c.ok ? 3 : 1);
      };
      s.choose = choose;
      $$('.fc-ch').forEach(b => b.onclick = () => choose(+b.dataset.ch));
      const first = $('.fc-ch'); if (first) first.focus();
    } else {
      $('#fcflip').onclick = () => flip();
      $('#fccard').onclick = e => { if (e.target.closest('button,a')) return; flip(); };
    }
    if (S().settings.autoplay && s.deck === 'words' && dir === 'es') C.speak(D.speakText(it));
  }
  function grade(g) {
    const s = session, it = s.q[s.i];
    const wasNew = !card(it);
    C.grade(it, g);
    if (s.deck === 'words' && G.EX && G.EX.tagOf) C.noteTag(G.EX.tagOf(it), g > 1);
    s.seen++; if (wasNew) s.fresh++; if (g === 1) s.again++; else s.ok++;
    // a missed card comes back a few cards later in this session (at most three times)
    if (g === 1) { s.tries[it] = (s.tries[it] || 0) + 1; if (s.tries[it] <= 3) s.q.splice(Math.min(s.q.length, s.i + 4), 0, it); }
    s.i++;
    show();
  }
  function finish() {
    const s = session; if (!s) return;
    session = null;
    const main = $('#main'), total = s.ok + s.again, D = DECKS[s.deck];
    const pct = s.qn ? Math.round(100 * s.qok / s.qn) : 0;
    main.innerHTML = `<section class="band fc-run"><h1>${!s.seen ? 'Session stopped' : s.qn ? (pct >= 90 ? '¡Excelente!' : pct >= 70 ? '¡Bien hecho!' : 'Good practice') : '¡Bien hecho!'}</h1>
      ${s.seen ? `<div class="kpis">${s.qn ? `<div><b>${s.qok}/${s.qn}</b><span>quiz score · ${pct}% right first time</span></div>` : ''}<div><b>${s.seen}</b><span>cards answered</span></div><div><b>${s.fresh}</b><span>new cards learned</span></div>${s.qn ? '' : `<div><b>${total ? Math.round(100 * s.ok / total) : 0}%</b><span>known</span></div>`}</div>
      ${s.missed.length ? `<h2>To look at again</h2><ul class="fc-missed">${s.missed.slice(0, 20).map(id => `<li>${D.label(id)}</li>`).join('')}</ul>` : ''}
      <p class="muted">Cards you marked <i>Again</i> come back in about 10 minutes; the rest are scheduled for just before you would forget them.</p>` : ''}
      <div class="row wrap"><button class="btn primary" id="fcmore">${s.force ? 'Another quiz' : 'Another round'}</button><a class="btn" href="#cards" id="fcback2">Back to flashcards</a><a class="btn ghost" href="#today">Today</a></div></section>`;
    $('#fcmore').onclick = () => s.force ? F.quiz(s.deck) : F.start(s.deck);
    $('#fcback2').onclick = e => { e.preventDefault(); A().render(); };
    C.checkBadges && C.checkBadges();
  }
  // a quiz on cards you have already studied: 20 at random, scored, and still updating their schedule
  F.quiz = deck => {
    const o = opts(), m = o[MODEKEY[deck]];
    let ids = deck === 'words' ? wordPool(o).filter(card) : deck === 'forms' ? formPool(o).filter(card) : conjPool(o).filter(card);
    if (ids.length < 4) { C.toast('Study a few cards first: the quiz only asks cards you have learned.'); return; }
    run(deck, shuffle(ids).slice(0, 20), 'Quiz · ' + ({ words: 'Palabras', forms: 'Formas de tus etapas', conj: 'Conjugación' })[deck], m === 'flip' ? 'mc' : m);
  };
  document.addEventListener('keydown', e => {
    const s = session; if (!s || !F.busy()) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !(e.target.disabled)) return;
    const it = s.q[s.i];
    if (it && it.intro) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('#fcnext') && $('#fcnext').click(); } return; }
    if ($('#fcstudy')) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('#fcstudy').click(); } return; }
    if (s.mode === 'mc' && !s.answered) { if (/^[1-9]$/.test(e.key)) { e.preventDefault(); s.choose(+e.key - 1); } return; }
    if (!s.flipped) { if ((e.key === ' ' || e.key === 'Enter') && s.mode === 'flip') { e.preventDefault(); s.flip(); } }
    else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); grade(+e.key); }
    if ((e.key === 'p' || e.key === 'P') && DECKS[s.deck] && it && !it.intro) C.speak(DECKS[s.deck].speakText(it));
  });

  // ---------- for other pages ----------
  F.unitFormCount = u => { const ids = unitForms(u); return { total: ids.length, fresh: ids.filter(id => !card(id)).length, untaught: ids.filter(isUntaught).length }; };
  F.todayLine = () => {
    const { o, w, dw, df, dc } = F.summary(), due = dw + df + dc;
    return `<p class="note fc-today">🃏 <b>Flashcards:</b> ${due ? `<b>${due}</b> due (${dw} words${df + dc ? `, ${df + dc} verb forms` : ''})` : 'nothing due'} · ${C.fmtN(w.known)} of ${C.fmtN(w.total)} words known long-term · <a href="#cards">Open flashcards</a></p>`;
  };
  // for tests
  F._deck = k => DECKS[k];
  F._ = { allWords, wordPool, formPool, unitForms, FORMINFO, conjPool, paradigm, isVerbWord, dueWords, dueForms, dueConj, run, sess: () => session };
})(window);
