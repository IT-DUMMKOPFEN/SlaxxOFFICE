<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    button, children, cls = 'tb-btn', title = '', open = $bindable(false), align = 'left',
  }: { button: Snippet; children: Snippet; cls?: string; title?: string; open?: boolean; align?: 'left' | 'right' } = $props();
  let root: HTMLDivElement;

  function onDoc(e: MouseEvent) {
    if (open && root && !root.contains(e.target as Node)) open = false;
  }
</script>

<svelte:window onmousedown={onDoc} onkeydown={(e) => open && e.key === 'Escape' && (open = false)} />

<div class="dd" bind:this={root}>
  <button class={cls} class:open {title} onmousedown={(e) => e.preventDefault()} onclick={() => (open = !open)}>{@render button()}</button>
  {#if open}
    <div class="dd-pop pop-panel" class:right={align === 'right'}>{@render children()}</div>
  {/if}
</div>
