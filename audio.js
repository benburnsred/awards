/* Song previews: any element with data-audio="url" plays that file in one shared player bar (play/pause, seek slider,
   time). Only one song plays at a time. Used by the awards page (2026/) and the ballot (vote/).
   A nominee gets a preview when its link in the Sheet points to an audio file, e.g. ../audio/2026/duwag.mp3. */
(function(){
  const isAudio = u => /\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?.*)?$/i.test(String(u || '').trim());
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

  const css = `
#awPlayer{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translate(-50%,140%);z-index:9000;
  width:min(520px,calc(100vw - 24px));display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;
  background:rgba(10,10,16,.94);border:1px solid var(--aw-accent,#e9c46a);box-shadow:0 18px 40px -12px rgba(0,0,0,.85);
  color:#f3efe6;font:600 13px/1.2 system-ui,sans-serif;transition:transform .35s cubic-bezier(.2,.8,.2,1);backdrop-filter:blur(8px)}
#awPlayer.on{transform:translate(-50%,0)}
#awPlayer button{flex:none;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;cursor:pointer;
  background:var(--aw-accent,#e9c46a);color:#0b0b10}
#awPlayer button svg{width:18px;height:18px;fill:currentColor}
#awPlayer .x{width:28px;height:28px;background:transparent;color:#aaa;font-size:18px}
#awPlayer .mid{flex:1;min-width:0}
#awPlayer .ttl{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:6px}
#awPlayer .ttl small{color:#a9a39a;font-weight:500}
#awPlayer .row{display:flex;align-items:center;gap:8px;font:500 11px/1 ui-monospace,monospace;color:#c9c3b8}
#awPlayer input[type=range]{flex:1;min-width:0;height:22px;margin:0;accent-color:var(--aw-accent,#e9c46a);cursor:pointer;touch-action:none}
[data-audio].aw-playing .aw-ico .p,[data-audio]:not(.aw-playing) .aw-ico .s{display:none}`;

  let bar, audio, btn, seek, cur, dur, ttl, active = null, dragging = false;

  // Inject the stylesheet immediately (not only when the player is first built), so a badge's
  // pause icon is hidden from the start — otherwise play and pause both show until a song plays.
  function injectStyle(){ if (document.getElementById('awStyle')) return;
    const st = document.createElement('style'); st.id = 'awStyle'; st.textContent = css; (document.head || document.documentElement).appendChild(st); }
  injectStyle();

  function build(){
    if (bar) return;
    injectStyle();
    bar = document.createElement('div'); bar.id = 'awPlayer'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Song preview');
    bar.innerHTML = `<button class="pp" aria-label="Play">${PLAY}</button>
      <div class="mid"><div class="ttl"></div><div class="row"><span class="cur">0:00</span>
      <input type="range" min="0" max="100" step="0.1" value="0" aria-label="Seek"><span class="dur">0:00</span></div></div>
      <button class="x" aria-label="Close player">✕</button>`;
    document.body.appendChild(bar);
    audio = new Audio(); audio.preload = 'metadata';
    btn = bar.querySelector('.pp'); seek = bar.querySelector('input'); cur = bar.querySelector('.cur'); dur = bar.querySelector('.dur'); ttl = bar.querySelector('.ttl');
    btn.onclick = () => audio.paused ? audio.play().catch(() => {}) : audio.pause();
    bar.querySelector('.x').onclick = close;
    seek.addEventListener('input', () => { dragging = true; cur.textContent = fmt(seek.value / 100 * (audio.duration || 0)); });
    seek.addEventListener('change', () => { if (audio.duration) audio.currentTime = seek.value / 100 * audio.duration; dragging = false; });
    audio.addEventListener('loadedmetadata', () => { dur.textContent = fmt(audio.duration); });
    audio.addEventListener('timeupdate', () => { if (dragging || !audio.duration) return; seek.value = audio.currentTime / audio.duration * 100; cur.textContent = fmt(audio.currentTime); });
    audio.addEventListener('play', sync); audio.addEventListener('pause', sync);
    audio.addEventListener('ended', () => { audio.currentTime = 0; sync(); });
  }

  function sync(){
    const on = !audio.paused;
    if (btn.dataset.on !== String(on)){ btn.dataset.on = on; btn.innerHTML = on ? PAUSE : PLAY; btn.setAttribute('aria-label', on ? 'Pause' : 'Play'); }
    document.querySelectorAll('[data-audio]').forEach(el => { const want = on && el.dataset.audio === active; if (el.classList.contains('aw-playing') !== want) el.classList.toggle('aw-playing', want); });
  }

  function open(el){
    build();
    const url = el.dataset.audio;
    if (url === active){ audio.paused ? audio.play().catch(() => {}) : audio.pause(); return; }
    active = url; audio.src = url; seek.value = 0; cur.textContent = dur.textContent = '0:00';
    ttl.innerHTML = esc(el.dataset.audioTitle || 'Preview') + (el.dataset.audioSub ? ` <small>· ${esc(el.dataset.audioSub)}</small>` : '');
    const accent = getComputedStyle(el).getPropertyValue('--c').trim(); if (accent) bar.style.setProperty('--aw-accent', accent);
    bar.classList.add('on'); audio.play().catch(() => {});
  }

  function close(){ if (!bar) return; audio.pause(); active = null; bar.classList.remove('on'); sync(); }

  // Capture phase, so tapping a preview never also picks the card or follows its link.
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-audio]'); if (!el) return;
    e.preventDefault(); e.stopPropagation(); open(el);
  }, true);

  // Cards re-render often; keep the playing card's pause icon in step.
  // Ignore changes inside the player bar itself (its own button redraws).
  new MutationObserver(ms => { if (audio && active && ms.some(m => !bar.contains(m.target))) sync(); }).observe(document.documentElement, {childList:true, subtree:true});

  window.AwAudio = {isAudio, icon: `<span class="aw-ico"><span class="p">${PLAY}</span><span class="s">${PAUSE}</span></span>`};
})();
