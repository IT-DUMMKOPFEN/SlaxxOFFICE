<script lang="ts">
  import { type Slide, type El, shapePath } from './model';

  let {
    slide, w, h, scale, editing = null, selected = [], interactive = false, onElDown, onElDbl, onTextInput, cls = '',
  }: {
    slide: Slide; w: number; h: number; scale: number; editing?: string | null; selected?: string[]; interactive?: boolean;
    onElDown?: (e: MouseEvent, el: El, handle?: string) => void; onElDbl?: (e: MouseEvent, el: El) => void;
    onTextInput?: (el: El, html: string) => void; cls?: string;
  } = $props();

  const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  function focusEdit(node: HTMLElement, active: boolean) {
    const apply = (a: boolean) => {
      if (!a) return;
      node.focus();
      const r = document.createRange();
      r.selectNodeContents(node);
      r.collapse(false);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(r);
    };
    apply(active);
    return { update: apply };
  }
</script>

<div class="slide-outer {cls}" style="width:{w * scale}px;height:{h * scale}px">
  <div class="slide" style="width:{w}px;height:{h}px;transform:scale({scale});background:{slide.bg}{slide.bgImage ? `;background-image:url(${slide.bgImage});background-size:cover;background-position:center` : ''}">
    {#each slide.els as el (el.id)}
      <div class="sel-el t-{el.type}" data-id={el.id} class:selected={selected.includes(el.id)} class:editing={editing === el.id}
        style="left:{el.x}px;top:{el.y}px;width:{el.w}px;height:{el.h}px;{el.rot ? `transform:rotate(${el.rot}deg);` : ''}"
        role="presentation"
        onmousedown={(e) => interactive && onElDown?.(e, el)}
        ondblclick={(e) => interactive && onElDbl?.(e, el)}>
        {#if el.type === 'shape'}
          <svg class="shape-svg" width={el.w} height={el.h} viewBox="{-(el.strokeW ?? 2) / 2} {-(el.strokeW ?? 2) / 2} {el.w + (el.strokeW ?? 2)} {el.h + (el.strokeW ?? 2)}" preserveAspectRatio="none" overflow="visible">
            <path d={shapePath(el.shape ?? 'rect', el.w, el.h)} fill={el.shape === 'line' ? 'none' : (el.fill ?? 'none')}
              stroke={el.stroke ?? (el.shape === 'line' ? '#222b38' : 'none')} stroke-width={el.stroke || el.shape === 'line' ? (el.strokeW ?? 2) : 0} vector-effect="non-scaling-stroke" />
          </svg>
        {:else if el.type === 'image'}
          <img src={el.src} alt="" draggable="false" style="width:100%;height:100%;object-fit:fill" />
        {/if}
        {#if el.type === 'text' || (el.type === 'shape' && el.shape !== 'line' && (el.html || editing === el.id))}
          <div class="tx valign-{el.valign ?? (el.type === 'shape' ? 'middle' : 'top')}"
            style="font-size:{el.fontSize ?? 18}px;color:{el.color ?? '#222b38'};text-align:{el.align ?? (el.type === 'shape' ? 'center' : 'left')};{el.bold ? 'font-weight:700;' : ''}{el.font ? `font-family:${el.font};` : ''}{el.type === 'text' && el.fill ? `background:${el.fill};` : ''}{el.type === 'text' && el.stroke ? `border:${el.strokeW ?? 1}px solid ${el.stroke};` : ''}">
            {#if editing === el.id}
              <div class="tx-inner" contenteditable="true" use:focusEdit={true} role="textbox" tabindex="0"
                oninput={(e) => onTextInput?.(el, (e.currentTarget as HTMLElement).innerHTML)}
                onmousedown={(e) => e.stopPropagation()}
                onpaste={(e) => { const tx = e.clipboardData?.getData('text/plain'); if (tx == null) return; e.preventDefault(); document.execCommand('insertText', false, tx.replace(/\r\n?/g, '\n')); }}>{@html el.html ?? ''}</div>
            {:else}
              <div class="tx-inner">{@html el.html ?? ''}</div>
            {/if}
          </div>
        {/if}
        {#if interactive && selected.includes(el.id) && editing !== el.id}
          {#each HANDLES as hd}
            <span class="hd hd-{hd}" style="--s:{1 / scale}" role="presentation" onmousedown={(e) => { e.stopPropagation(); onElDown?.(e, el, hd); }}></span>
          {/each}
        {/if}
      </div>
    {/each}
  </div>
</div>
