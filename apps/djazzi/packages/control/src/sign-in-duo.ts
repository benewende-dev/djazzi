import { D_BODY, D_BOX, D_EYES, D_EYE_R } from './d-mark.js';

// DJAZZI(04/12/2026, maquette « Connexion Djazzi » validée,
// claude.ai/artifact/7m4VG96dnrDZefLQXHnyWR): the sign-in page gets the
// onboarding's cast (renderer djazzi-onboarding/shape.tsx) on a soft stage,
// flat colours and no gradient, as the founder asked. The D speaks in a
// bubble, everyone's eyes follow the field being typed in, and six pips under
// the D fill with the code. window.duo keeps the API the page already calls.

const FRIENDS = [
  // name, path, colour, eyes (viewBox 0 0 100 100)
  ['pebble', 'M50 14 C76 14 92 32 90 56 C88 78 70 90 48 88 C24 86 8 70 10 48 C12 28 28 14 50 14 Z', '#FF6A1A', [[42, 44], [58, 44]]],
  ['dome', 'M14 82 V50 C14 28 30 14 50 14 C70 14 86 28 86 50 V82 C86 86 84 88 80 88 H20 C16 88 14 86 14 82 Z', '#1F7BFF', [[42, 44], [58, 44]]],
  ['drop', 'M50 10 C64 30 84 44 84 62 C84 80 69 90 50 90 C31 90 16 80 16 62 C16 44 36 30 50 10 Z', '#12C26B', [[42, 58], [58, 58]]],
  ['cloud', 'M28 84 C14 84 6 74 6 62 C6 50 15 42 26 42 C26 26 38 14 52 14 C66 14 77 24 79 37 C89 39 96 48 96 60 C96 73 86 84 72 84 Z', '#FFA31A', [[44, 50], [60, 50]]],
] as const;

function friend([name, d, colour, eyes]: (typeof FRIENDS)[number]): string {
  const dots = eyes.map(([x, y]) => `<circle class="dj-eye" cx="${x}" cy="${y}" r="5.2" fill="#0A0A0A"/>`).join('');
  return `<div class="dj-who dj-${name}"><svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="${d}" fill="${colour}"/><g class="dj-look">${dots}</g></svg></div>`;
}

function theD(): string {
  const eyes = D_EYES.map(e => `<circle class="dj-eye" cx="${e.cx}" cy="${e.cy}" r="${D_EYE_R}"/>`).join('');
  return `<div class="dj-who dj-d"><svg viewBox="${D_BOX.x} ${D_BOX.y} ${D_BOX.size} ${D_BOX.size}" aria-hidden="true" focusable="false"><path d="${D_BODY}"/><g class="dj-look">${eyes}</g></svg></div>`;
}

export function duoStage(): string {
  const pips = Array.from({ length: 6 }, (_, i) => `<span style="animation-delay:${i * 0.12}s"></span>`).join('');
  return `<aside class="duo-stage">
  <div class="dj-scene">
    <p class="bubble" id="say1" aria-live="polite"><b></b><span></span></p>
    ${FRIENDS.map(friend).join('')}
    ${theD()}
    <div class="dj-pips" hidden>${pips}</div>
  </div>
</aside>`;
}

export const DUO_CSS = `
.duo-stage { position:relative; background:var(--stage); border-radius:28px; overflow:hidden; display:grid; place-items:center; --lx:0; --ly:0; }
/* A fixed scene, centred: the cast keeps its drawing whatever the window. */
.dj-scene { position:relative; width:520px; height:520px; flex:none; }
.dj-who { position:absolute; animation:dj-bob 3.2s ease-in-out infinite; }
.dj-who svg { display:block; width:100%; height:100%; overflow:visible; }
.dj-d { left:204px; top:176px; width:112px; height:112px; }
.dj-d path { fill:var(--ink); }
.dj-d .dj-eye { fill:var(--stage); }
.dj-pebble { left:40px; top:250px; width:92px; height:92px; animation-delay:.3s; }
.dj-dome { left:380px; top:190px; width:84px; height:84px; animation-delay:.7s; }
.dj-drop { left:410px; top:330px; width:70px; height:70px; animation-delay:1.1s; }
.dj-cloud { left:110px; top:400px; width:64px; height:64px; animation-delay:1.5s; }
/* The eyes turn toward the field being typed in (--lx, --ly in -1..1). */
.dj-look { transition:transform .45s; transform:translate(calc(var(--lx) * 4px), calc(var(--ly) * 3px)); }
.dj-d .dj-look { transform:translate(calc(var(--lx) * 14px), calc(var(--ly) * 12px)); }
.dj-eye { transform-box:fill-box; transform-origin:center; animation:dj-blink 4.2s infinite; }
.duo-stage.shut .dj-eye { animation:none; transform:scaleY(.12); }
.duo-stage.no .dj-d { animation:dj-no .5s ease-in-out; }
.duo-stage.hop .dj-who { animation:dj-hop .9s ease-in-out 2; }
.bubble { position:absolute; left:160px; bottom:368px; max-width:300px; margin:0; background:var(--card); color:var(--ink); font-size:15px; line-height:1.4; padding:12px 16px; border-radius:18px; border-bottom-left-radius:6px; box-shadow:0 10px 30px -18px rgb(10 10 10 / .35); opacity:0; transform:translateY(6px); transition:opacity .2s, transform .2s; }
.bubble.on { opacity:1; transform:none; }
.bubble b { font-weight:600; }
.bubble span:not(:empty)::before { content:" "; }
.bubble.err b { color:var(--error); }
.dj-pips { position:absolute; left:50%; top:304px; transform:translateX(-50%); display:flex; gap:6px; }
.dj-pips span { width:30px; height:38px; border-radius:9px; background:var(--line); animation:dj-dim 1.2s ease-in-out infinite; transition:background .15s; }
.dj-pips span.on { background:var(--ink); animation:none; }
.duo-stage.err .dj-pips span { background:var(--error); animation:none; }
@keyframes dj-bob { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-10px); } }
@keyframes dj-hop { 0%,100% { transform:translateY(0); } 40% { transform:translateY(-22px); } }
@keyframes dj-no { 0%,100% { transform:translateX(0); } 20%,60% { transform:translateX(-9px); } 40%,80% { transform:translateX(9px); } }
@keyframes dj-blink { 0%,44%,50%,100% { transform:scaleY(1); } 47% { transform:scaleY(.1); } }
@keyframes dj-dim { 0%,100% { opacity:.4; } 50% { opacity:1; } }
/* Narrow windows and phones: the stage goes on top, smaller, two friends. */
@media (max-width:819px) {
  .duo-stage { height:230px; border-radius:26px; }
  .dj-scene { width:360px; height:230px; }
  .dj-d { left:138px; top:92px; width:84px; height:84px; }
  .dj-pebble { left:22px; top:118px; width:70px; height:70px; }
  .dj-dome { left:272px; top:100px; width:64px; height:64px; }
  .dj-drop, .dj-cloud { display:none; }
  .bubble { left:20px; top:16px; bottom:auto; max-width:250px; font-size:14px; padding:10px 14px; }
  .dj-pips { top:auto; bottom:12px; gap:5px; }
  .dj-pips span { width:18px; height:22px; border-radius:6px; }
}
@media (prefers-reduced-motion:reduce) {
  .duo-stage *, .duo-stage { animation:none !important; transition:none !important; }
}
`;

export const DUO_JS = `
(() => {
  const stage=document.querySelector('.duo-stage');
  if(!stage) return;
  const bubble=stage.querySelector('#say1');
  const pips=stage.querySelector('.dj-pips');
  function say(a,b,opts) {
    bubble.classList.toggle('err',Boolean(opts&&opts.err));
    stage.classList.toggle('err',Boolean(opts&&opts.err));
    bubble.classList.toggle('on',Boolean(a||b));
    bubble.firstChild.textContent=a||'';
    bubble.lastChild.textContent=b||'';
  }
  // Replays a one-off move (hop, a shake of the head) even twice in a row.
  function act(kind) {
    const cls=kind==='shake'?'no':'hop';
    stage.classList.remove(cls);
    void stage.offsetWidth;
    stage.classList.add(cls);
    setTimeout(()=>stage.classList.remove(cls),1900);
  }
  // Eyes toward the field: its centre against the stage's, clamped to -1..1.
  function watch(el) {
    if(!el) return;
    const s=stage.getBoundingClientRect(), r=el.getBoundingClientRect();
    const k=(v)=>Math.max(-1,Math.min(1,v));
    stage.style.setProperty('--lx',k(((r.left+r.width/2)-(s.left+s.width/2))/(s.width/2)).toFixed(2));
    stage.style.setProperty('--ly',k(((r.top+r.height/2)-(s.top+s.height/2))/(s.height/2)).toFixed(2));
  }
  function code(n) {
    pips.hidden=n==null;
    [...pips.children].forEach((p,i)=>p.classList.toggle('on',n!=null&&i<n));
  }
  window.duo={say,act,watch,code,shut(on){stage.classList.toggle('shut',Boolean(on));},wait(on){stage.setAttribute('aria-busy',String(on));}};
})();
`;
