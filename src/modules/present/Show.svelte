<script lang="ts">
  import { onMount, onDestroy, untrack } from 'svelte';
  import SlideView from './SlideView.svelte';
  import type { Presentation } from './model';
  import { pt } from './i18n';
  import { isTauri } from '../../lib/platform';

  let { pres, start, onexit }: { pres: Presentation; start: number; onexit: (last: number) => void } = $props();

  let idx = $state(untrack(() => start));
  let prev = $state<number | null>(null);
  let dir = $state(1);
  let anim = $state(0);
  let black = $state(false);
  let presenter = $state(false);
  let ended = $state(false);
  let vw = $state(window.innerWidth), vh = $state(window.innerHeight);
  let t0 = Date.now();
  let elapsed = $state('0:00');
  let clockTimer = 0;
  let hideCursor = $state(false);
  let cursorTimer = 0;

  const n = $derived(pres.slides.length);
  const mainScale = $derived(presenter ? Math.min((vw * 0.62) / pres.w, (vh * 0.72) / pres.h) : Math.min(vw / pres.w, vh / pres.h));
  const nextScale = $derived(Math.min((vw * 0.3) / pres.w, (vh * 0.3) / pres.h));
  const transition = $derived(pres.slides[idx]?.transition ?? 'none');

  function go(to: number) {
    if (ended) { if (to < idx + 1) { ended = false; } return; }
    if (to >= n) { ended = true; return; }
    if (to < 0 || to === idx) return;
    dir = to > idx ? 1 : -1;
    prev = idx;
    idx = to;
    anim++;
    const a = anim;
    setTimeout(() => { if (anim === a) prev = null; }, 650);
  }
  function key(e: KeyboardEvent) {
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n'].includes(k)) { e.preventDefault(); if (ended) exit(); else go(idx + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p'].includes(k) && k !== 'p') { e.preventDefault(); if (ended) ended = false; else go(idx - 1); }
    else if (k === 'Home') go(0);
    else if (k === 'End') go(n - 1);
    else if (k === 'Escape') { e.preventDefault(); exit(); }
    else if (k.toLowerCase() === 'b' || k === '.') black = !black;
    else if (k.toLowerCase() === 'p') presenter = !presenter;
    else if (/^\d$/.test(k)) { /* number + Enter jump could go here */ }
  }
  async function setFullscreen(on: boolean) {
    try {
      if (isTauri) {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().setFullscreen(on);
      } else if (on) await document.documentElement.requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch { /* ignore */ }
  }
  function exit() { setFullscreen(false); onexit(Math.min(idx, n - 1)); }
  function onResize() { vw = window.innerWidth; vh = window.innerHeight; }
  function onMove() { hideCursor = false; clearTimeout(cursorTimer); cursorTimer = window.setTimeout(() => (hideCursor = true), 2500); }

  onMount(() => {
    setFullscreen(true);
    clockTimer = window.setInterval(() => {
      const s = Math.floor((Date.now() - t0) / 1000);
      elapsed = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }, 500);
    onMove();
  });
  onDestroy(() => { clearInterval(clockTimer); clearTimeout(cursorTimer); });
</script>

<svelte:window onkeydown={key} onresize={onResize} onmousemove={onMove} />

<div class="show" class:presenter class:nocursor={hideCursor && !presenter} role="presentation"
  onclick={(e) => { if ((e.target as HTMLElement).closest('a,button')) return; if (ended) exit(); else go(idx + 1); }}
  oncontextmenu={(e) => { e.preventDefault(); go(idx - 1); }}>
  <div class="show-stage" style="width:{pres.w * mainScale}px;height:{pres.h * mainScale}px">
    {#if prev !== null && transition !== 'none'}
      {#key 'p' + anim}
        <div class="show-layer out t-{transition}" style="--dir:{dir}"><SlideView slide={pres.slides[prev]} w={pres.w} h={pres.h} scale={mainScale} /></div>
      {/key}
    {/if}
    {#key anim}
      <div class="show-layer in t-{prev !== null ? transition : 'none'}" style="--dir:{dir}"><SlideView slide={pres.slides[idx]} w={pres.w} h={pres.h} scale={mainScale} /></div>
    {/key}
    {#if black}<div class="show-black"></div>{/if}
    {#if ended}<div class="show-end"><b>{pt('end')}</b><span>{pt('endHint')}</span></div>{/if}
  </div>
  {#if presenter}
    <aside class="pv-side">
      <div class="pv-time">{pt('elapsed')}: <b>{elapsed}</b> · {pt('slide')} {idx + 1} {pt('of')} {n}</div>
      <div class="pv-label">{pt('next')}</div>
      {#if idx + 1 < n}<SlideView slide={pres.slides[idx + 1]} w={pres.w} h={pres.h} scale={nextScale} cls="pv-next" />{:else}<div class="pv-next-end" style="width:{pres.w * nextScale}px;height:{pres.h * nextScale}px">{pt('end')}</div>{/if}
      <div class="pv-notes">{pres.slides[idx]?.notes || '—'}</div>
      <div class="pv-help">{pt('help')}</div>
    </aside>
  {/if}
</div>
