<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { MenuItem } from '../lib/menu';
  import MenuList from './MenuList.svelte';

  let {
    items, button, cls = 'mb-item', title = '', align = 'left',
  }: { items: () => MenuItem[]; button: Snippet; cls?: string; title?: string; align?: 'left' | 'right' } = $props();

  let open = $state(false);
  let root: HTMLDivElement;

  function onDoc(e: MouseEvent) {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }
  function onKey(e: KeyboardEvent) {
    if (open && e.key === 'Escape') open = false;
  }
</script>

<svelte:window onmousedown={onDoc} onkeydown={onKey} />

<div class="dd" bind:this={root}>
  <button class={cls} class:open {title} onclick={() => (open = !open)}>{@render button()}</button>
  {#if open}
    <div class="dd-pop" class:right={align === 'right'}>
      <MenuList items={items()} onclose={() => (open = false)} />
    </div>
  {/if}
</div>
