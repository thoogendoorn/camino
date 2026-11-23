/* Camino — voice call with the tutor (Claude).
   A spoken conversation: the tutor speaks, the microphone listens, a short silence ends your turn, the tutor answers.
   Works with any tutor mode (role-play, debate, interview, phone call, retell, free chat).
   Speech: claude.ai's own voice and dictation when the page runs there, otherwise the browser's.
   The microphone is never on while the tutor speaks, so it can't hear itself. */
(function (G) {
  'use strict';
  const { $, $$, esc } = C;
  const V = G.VOICE = {};
  const T = () => G.App.tutor;
  const st = {
    state: 'off',      // off · thinking · speaking · listening · finishing · ready
    buf: '', live: '', timer: null, retries: 0, err: '',
    slow: false, subs: true, lastSay: '', help: '', trans: {}
  };
  const prefs = () => { const s = C.S.settings; s.vc = Object.assign({ auto: true, silence: 1.6 }, s.vc || {}); return s.vc; };
  V.busy = () => st.state !== 'off' && (location.hash || '').slice(1) === 'tutor';

  // the spoken part of a reply, and the correction (shown, not read aloud)
  const parts = text => {
    const t = String(text || '');
    const m = t.match(/\n\s*\n\s*\**Correcci[oó]n\**:?|\**Correcci[oó]n\**:/i);
    const say = (m ? t.slice(0, m.index) : t.split(/\n\s*\n/)[0]).trim();
    const fix = m ? t.slice(m.index + m[0].length).trim() : '';
    return { say, fix };
  };

  // ---------- markup ----------
  const LABEL = {
    off: ['Start the call', 'Tap the button (or press Space). Lucía answers first, then it is your turn.'],
    thinking: ['…', 'Lucía is thinking'],
    speaking: ['Lucía is speaking', 'Tap to interrupt and answer straight away'],
    listening: ['Listening…', 'Speak Spanish. A short pause ends your turn, or tap to send now'],
    finishing: ['…', 'Sending what you said'],
    ready: ['Your turn', 'Tap the button or press Space, then speak']
  };
  V.panel = () => {
    const p = prefs(), [big, small] = LABEL[st.state] || LABEL.off;
    const noMic = !C.dict;
    return `<div class="vc" id="vc">
      <button class="vc-orb s-${st.state}" id="vcorb" type="button" aria-label="${esc(big)}">${st.state === 'speaking' ? G.ICON.speaker : G.ICON.mic}<span class="vc-ring"></span></button>
      <p class="vc-big" id="vcbig" aria-live="polite">${esc(big)}</p><p class="vc-small muted" id="vcsmall">${esc(st.err || small)}</p>
      <p class="vc-live" id="vclive" lang="es">${esc((st.buf + ' ' + st.live).trim())}</p>
      ${noMic ? `<p class="note">This browser can't turn speech into text (Chrome, Edge and Safari can). You still hear Lucía; type your answers here.</p><form class="chat-in" id="vctype"><textarea id="vcin" rows="2" lang="es" placeholder="Escribe tu respuesta…"></textarea><button class="btn primary">Send</button></form>` : ''}
      <div class="row wrap vc-ctl">
        <button class="btn small" id="vcrep" type="button" ${st.lastSay ? '' : 'disabled'}>↻ Repeat</button>
        <button class="btn small" id="vcslow" type="button" aria-pressed="${st.slow}">${st.slow ? '✓ ' : ''}Slower</button>
        <button class="btn small" id="vcsubs" type="button" aria-pressed="${st.subs}">${st.subs ? '✓ ' : ''}Subtitles</button>
        <button class="btn small" id="vctr" type="button" ${st.lastSay ? '' : 'disabled'}>Translate the last reply</button>
        ${st.state !== 'off' ? '<button class="btn small vc-end" id="vcend" type="button">End call</button>' : ''}
      </div>
      <label class="vc-opt"><input type="checkbox" id="vcauto" ${p.auto ? 'checked' : ''}> Hands-free: listen as soon as Lucía stops talking</label>
      <details class="vc-help"><summary>¿Cómo se dice…? Get a phrase you need</summary>
        <form class="row" id="vchelp"><input id="vchin" placeholder="Type it in English or Dutch" aria-label="What you want to say"><button class="btn small">Ask</button></form>
        <p id="vchout" lang="es">${st.help}</p></details>
    </div>`;
  };
  V.bubbles = () => {
    const msgs = T().state().msgs;
    if (!msgs.length) return `<div class="msg assistant empty">Start the call: Lucía greets you and asks a question.</div>`;
    return msgs.map((m, i) => {
      if (m.role === 'user') return `<div class="msg user" lang="es">${esc(m.content)}</div>`;
      const { say, fix } = parts(m.content);
      return `<div class="msg assistant${st.subs ? '' : ' hide'}" data-i="${i}"><div class="vtext" lang="es" ${st.subs ? '' : 'title="Subtitles are off: tap to read"'}>${esc(say || '…')}</div>${st.trans[i] ? `<div class="vtrans">${esc(st.trans[i])}</div>` : ''}${fix ? `<div class="vc-fix"><b>Corrección</b> ${C.md(fix)}</div>` : ''}</div>`;
    }).join('');
  };
  const paint = () => {
    const vc = $('#vc'); if (!vc) return;
    const [big, small] = LABEL[st.state] || LABEL.off;
    const orb = $('#vcorb'); orb.className = 'vc-orb s-' + st.state; orb.innerHTML = (st.state === 'speaking' ? G.ICON.speaker : G.ICON.mic) + '<span class="vc-ring"></span>'; orb.setAttribute('aria-label', big);
    $('#vcbig').textContent = big; $('#vcsmall').textContent = st.err || small;
    $('#vclive').textContent = (st.buf + ' ' + st.live).trim();
    $('#vcrep').disabled = !st.lastSay; $('#vctr').disabled = !st.lastSay;
    const end = $('#vcend'); if (st.state !== 'off' && !end) { const b = document.createElement('button'); b.className = 'btn small vc-end'; b.id = 'vcend'; b.type = 'button'; b.textContent = 'End call'; b.onclick = endCall; $('.vc-ctl').appendChild(b); } else if (st.state === 'off' && end) end.remove();
  };
  const setState = s => { st.state = s; if (s !== 'ready') st.err = ''; paint(); };
  const paintChat = () => { const box = $('#chat'); if (!box) return; box.innerHTML = V.bubbles(); box.scrollTop = 1e9; bindBubbles(); };
  const bindBubbles = () => $$('#chat .msg.assistant.hide').forEach(b => b.onclick = () => b.classList.remove('hide'));

  // ---------- the conversation loop ----------
  async function tutorTurn() {
    setState('thinking');
    const pending = T().reply(text => { const last = $$('#chat .msg.assistant').pop(); if (last) { const v = $('.vtext', last); if (v) v.textContent = parts(text).say || '…'; } });
    paintChat();
    const live = await pending;
    paintChat();
    if (st.state === 'off') return;
    if (live.err) { st.err = live.content; setState('ready'); return; }
    const { say } = parts(live.content);
    await speak(say);
  }
  async function speak(text) {
    stopListening();
    st.lastSay = text;
    setState('speaking');
    await C.speakAsync(text, { slow: st.slow });
    if (st.state !== 'speaking') return; // interrupted
    if (prefs().auto && C.dict) listen(); else setState('ready');
  }
  function listen() {
    if (!C.dict) { setState('ready'); const i = $('#vcin'); if (i) i.focus(); return; }
    C.stopSpeak();
    st.buf = ''; st.live = '';
    setState('listening');
    C.dictOn({
      partial: ({ text }) => { if (st.state !== 'listening' && st.state !== 'finishing') return; st.live = text || ''; paint(); quietTimer(); },
      final: ({ text }) => { if (st.state !== 'listening' && st.state !== 'finishing') return; st.buf = (st.buf + ' ' + (text || '')).trim(); st.live = ''; paint(); quietTimer(); },
      state: ({ state }) => { if (state === 'idle' && st.state === 'listening') recognizerStopped(); }
    });
    let p; try { p = C.dict.start(); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).catch(e => {
      if (st.state !== 'listening') return;
      st.err = e && e.code === 'not_granted' ? 'The microphone is blocked: allow it for this page, or type below.' : 'Tap the button (or press Space) when you want to answer.';
      setState('ready');
    });
  }
  // a pause after you have said something ends your turn
  function quietTimer() {
    clearTimeout(st.timer);
    if (!(st.buf || st.live)) return;
    st.timer = setTimeout(() => { if (st.state === 'listening') finishTurn(); }, prefs().silence * 1000);
  }
  function recognizerStopped() {
    if (st.buf || st.live) return finishTurn();
    // heard nothing: try again a couple of times when hands-free, then wait for a tap
    if (prefs().auto && st.retries++ < 2) { setTimeout(() => { if (st.state === 'listening') listen(); }, 250); return; }
    st.retries = 0; setState('ready');
  }
  async function finishTurn() {
    clearTimeout(st.timer);
    if (st.state !== 'listening') return;
    setState('finishing');
    try { await C.dict.stop(); } catch (e) { }
    const text = (st.buf + ' ' + st.live).replace(/\s+/g, ' ').trim();
    st.buf = ''; st.live = ''; st.retries = 0;
    if (!text) { setState('ready'); return; }
    sendLearner(text);
  }
  function sendLearner(text) {
    T().state().msgs.push({ role: 'user', content: text });
    paintChat();
    tutorTurn();
  }
  function stopListening() { clearTimeout(st.timer); if (C.dict && (st.state === 'listening' || st.state === 'finishing')) { try { C.dict.stop().catch(() => { }); } catch (e) { } } }
  function orb() {
    const s = st.state;
    if (s === 'off') { const chat = T().state(); st.retries = 0; if (!chat.msgs.length) tutorTurn(); else listen(); return; }
    if (s === 'speaking') { C.stopSpeak(); listen(); return; }   // barge in
    if (s === 'listening') { if (st.buf || st.live) finishTurn(); else { stopListening(); setState('ready'); } return; }
    if (s === 'ready') { listen(); return; }
  }
  function endCall() {
    V.stop();
    G.App.render(); // shows "Finish and get feedback" once you have spoken a few times
  }
  V.stop = () => { clearTimeout(st.timer); stopListening(); C.stopSpeak(); st.state = 'off'; st.buf = st.live = ''; st.err = ''; };

  // ---------- extras ----------
  async function translateLast() {
    const msgs = T().state().msgs; let i = msgs.length - 1; while (i >= 0 && msgs[i].role !== 'assistant') i--;
    if (i < 0) return;
    const b = $('#vctr'); b.disabled = true; b.textContent = 'Translating…';
    try {
      const r = await C.ai.ask(`Translate this Spanish into natural English. Reply with the translation only.\n\n${parts(msgs[i].content).say}`, { tier: 'default', cache: true, max: 300 });
      st.trans[i] = (r.text || '').trim();
    } catch (e) { st.trans[i] = C.ai.errText(e); }
    b.disabled = false; b.textContent = 'Translate the last reply';
    paintChat();
  }
  async function helpPhrase(q) {
    const out = $('#vchout'); out.textContent = '…';
    const lv = C.currentLevel(), chat = T().state(), last = chat.msgs.filter(m => m.role === 'assistant').slice(-1)[0];
    try {
      const r = await C.ai.ask(`A ${lv} learner of Castilian Spanish is in a spoken conversation${last ? ` (the tutor just said: "${parts(last.content).say}")` : ''} and wants to say: "${q}". Give one natural way to say it in Castilian Spanish at ${lv} level, then " — " and a 3–8 word English gloss. Nothing else.`, { tier: 'default', cache: true, max: 200 });
      st.help = esc((r.text || '').trim());
      out.innerHTML = st.help + (C.canSpeak() ? ` <button class="btn small ghost" id="vchsay" type="button" aria-label="Listen">🔊</button>` : '');
      const sb = $('#vchsay'); if (sb) sb.onclick = () => C.speak(((r.text || '').split(' — ')[0]));
    } catch (e) { out.textContent = C.ai.errText(e); }
  }

  V.bind = () => {
    $('#vcorb').onclick = orb;
    $('#vcrep').onclick = () => { if (st.lastSay) { C.stopSpeak(); speak(st.lastSay); } };
    $('#vcslow').onclick = () => { st.slow = !st.slow; const b = $('#vcslow'); b.setAttribute('aria-pressed', st.slow); b.textContent = (st.slow ? '✓ ' : '') + 'Slower'; };
    $('#vcsubs').onclick = () => { st.subs = !st.subs; const b = $('#vcsubs'); b.setAttribute('aria-pressed', st.subs); b.textContent = (st.subs ? '✓ ' : '') + 'Subtitles'; paintChat(); };
    $('#vctr').onclick = translateLast;
    const end = $('#vcend'); if (end) end.onclick = endCall;
    $('#vcauto').onchange = e => { prefs().auto = e.target.checked; C.save(); };
    $('#vchelp').onsubmit = e => { e.preventDefault(); const q = $('#vchin').value.trim(); if (q) helpPhrase(q); };
    const tf = $('#vctype'); if (tf) {
      const send = () => { const v = $('#vcin').value.trim(); if (!v || st.state === 'thinking' || st.state === 'speaking') return; $('#vcin').value = ''; if (st.state === 'off' && !T().state().msgs.length) { tutorTurn(); return; } sendLearner(v); };
      tf.onsubmit = e => { e.preventDefault(); send(); };
      $('#vcin').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
    }
    bindBubbles();
    const box = $('#chat'); if (box) box.scrollTop = 1e9;
  };
  document.addEventListener('keydown', e => {
    if (!$('#vc') || e.key !== ' ' || e.repeat) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY|A)$/.test(e.target.tagName)) return;
    e.preventDefault(); orb();
  });
  addEventListener('hashchange', () => { if ((location.hash || '').slice(1) !== 'tutor' && st.state !== 'off') V.stop(); });
  V._ = { st, parts, finishTurn, sendLearner };
})(window);
