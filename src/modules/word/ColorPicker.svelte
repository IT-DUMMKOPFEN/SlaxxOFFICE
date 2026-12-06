<script lang="ts">
  import Popover from '../../components/Popover.svelte';
  import { icon } from '../../lib/icons';
  import { wt } from './i18n';

  let { kind, current, onpick }: { kind: 'text' | 'highlight'; current: string | null; onpick: (c: string | null) => void } = $props();
  let open = $state(false);
  let custom = $state('#3b8cff');

  const TEXT = [
    '#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#d9d9d9', '#efefef', '#ffffff',
    '#c0392b', '#e74c3c', '#e67e22', '#f1c40f', '#27ae60', '#16a085', '#2980b9', '#8e44ad',
    '#7f1d1d', '#9a3412', '#a16207', '#166534', '#115e59', '#1e3a8a', '#1f63c9', '#6b21a8',
    '#fca5a5', '#fdba74', '#fde047', '#86efac', '#5eead4', '#93c5fd', '#c4b5fd', '#f9a8d4',
  ];
  const MARK = ['#fff59d', '#ffe082', '#ffccbc', '#f8bbd0', '#e1bee7', '#c5cae9', '#b3e5fc', '#b2dfdb', '#c8e6c9', '#dcedc8', '#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#d9d9d9', '#ffffff'];
  const colors = $derived(kind === 'text' ? TEXT : MARK);

  function pick(c: string | null) { open = false; onpick(c); }
</script>

<Popover bind:open cls="tb-btn wide color-btn" title={kind === 'text' ? wt('color') : wt('highlight')}>
  {#snippet button()}
    {@html icon(kind === 'text' ? 'textColor' : 'highlighter')}
    <span class="color-bar" style="background:{current ?? (kind === 'text' ? 'var(--text)' : 'transparent')}"></span>
    <span class="caret">▾</span>
  {/snippet}
  {#snippet children()}
    <div class="swatches">
      <button class="sw-auto" onclick={() => pick(null)}>{kind === 'text' ? wt('auto') : wt('none')}</button>
      <div class="sw-grid" class:small={kind !== 'text'}>
        {#each colors as c}
          <button class="sw" style="background:{c}" title={c} aria-label={c} onclick={() => pick(c)}></button>
        {/each}
      </div>
      <label class="sw-custom">
        <input type="color" bind:value={custom} />
        <button class="btn" onclick={() => pick(custom)}>{wt('custom').replace(' …', '')}</button>
      </label>
    </div>
  {/snippet}
</Popover>
