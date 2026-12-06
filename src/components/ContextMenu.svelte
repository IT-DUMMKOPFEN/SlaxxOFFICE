<script lang="ts">
  import type { MenuItem } from '../lib/menu';
  import MenuList from './MenuList.svelte';

  let { x, y, items, onclose }: { x: number; y: number; items: MenuItem[]; onclose: () => void } = $props();
  let el: HTMLDivElement;
  let pos = $state({ x: 0, y: 0 });

  $effect(() => {
    // keep the menu inside the window
    const r = el.getBoundingClientRect();
    pos = { x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) };
  });
</script>

<svelte:window onmousedown={(e) => !el.contains(e.target as Node) && onclose()} onkeydown={(e) => e.key === 'Escape' && onclose()} onblur={onclose} />

<div class="ctx-menu" bind:this={el} style="left:{pos.x}px; top:{pos.y}px">
  <MenuList {items} {onclose} />
</div>
