<script lang="ts">
  import type { MenuItem } from '../lib/menu';
  import { icon } from '../lib/icons';
  import MenuList from './MenuList.svelte';

  let { items, onclose, sub = false }: { items: MenuItem[]; onclose: () => void; sub?: boolean } = $props();
  let openSub = $state(-1);

  function run(i: number) {
    const it = items[i];
    if (it === 'sep' || it.disabled) return;
    if (it.sub) { openSub = openSub === i ? -1 : i; return; }
    onclose();
    it.action?.();
  }
</script>

<div class="menu-list" class:sub role="menu">
  {#each items as it, i}
    {#if it === 'sep'}
      <div class="menu-sep"></div>
    {:else}
      <div class="menu-row" role="none" onmouseenter={() => (openSub = it.sub ? i : -1)}>
        <button class="menu-item" class:disabled={it.disabled} role="menuitem" disabled={it.disabled} onclick={() => run(i)}>
          <span class="mi-icon">
            {#if it.checked}{@html icon('check')}{:else if it.icon}{@html icon(it.icon)}{/if}
          </span>
          <span class="mi-label">{it.label}</span>
          {#if it.kbd}<span class="mi-kbd">{it.kbd}</span>{/if}
          {#if it.sub}<span class="mi-chev">{@html icon('chevron')}</span>{/if}
        </button>
        {#if it.sub && openSub === i}
          <MenuList items={it.sub} {onclose} sub />
        {/if}
      </div>
    {/if}
  {/each}
</div>
