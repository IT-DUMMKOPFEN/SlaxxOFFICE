<script lang="ts">
  import { dialogs, settings } from '../lib/state.svelte';
  import { t, mk } from '../lib/i18n';
  import { icon } from '../lib/icons';
  import { openExternal } from '../lib/platform';
  import { HELP, SHORTCUTS } from '../content/help';
  import { HISTORY, ERAS, INTRO, OUTRO, type Era } from '../content/history';

  const VERSION = __APP_VERSION__;
  let helpTopic = $state('start');
  const L = $derived(settings.lang);
  const eras = Object.keys(ERAS) as Era[];

  function close() { dialogs.open = null; }
  const keys = (k: string) => k.replaceAll('Mod', mk());

  const THIRD = [
    ['Tauri 2', 'MIT / Apache-2.0', 'https://tauri.app'],
    ['Svelte 5', 'MIT', 'https://svelte.dev'],
    ['CodeMirror 6 + Lezer', 'MIT', 'https://codemirror.net'],
    ['Vite', 'MIT', 'https://vitejs.dev'],
    ['Tiptap + ProseMirror', 'MIT', 'https://tiptap.dev'],
    ['docx', 'MIT', 'https://docx.js.org'],
    ['JSZip', 'MIT / GPL-3.0', 'https://stuk.github.io/jszip/'],
    ['pdfmake (Roboto: Apache-2.0)', 'MIT', 'https://pdfmake.github.io'],
    ['PptxGenJS', 'MIT', 'https://gitbrent.github.io/PptxGenJS/'],
    ['spellbook', 'MPL-2.0', 'https://github.com/helix-editor/spellbook'],
    ['Wörterbücher / Dictionaries', 'GPL / LGPL / MPL …', 'https://github.com/wooorm/dictionaries'],
  ];
</script>

{#if dialogs.open}
  <div class="modal-back" role="presentation" onmousedown={(e) => e.target === e.currentTarget && close()}>
    <div class="modal" class:wide={dialogs.open === 'help' || dialogs.open === 'history'} role="dialog" aria-modal="true">
      <div class="modal-head">
        {#if dialogs.open === 'help'}{@html icon('help')}<h2>{t('menu.helpTopics')}</h2>
        {:else if dialogs.open === 'shortcuts'}{@html icon('keyboard')}<h2>{t('menu.shortcuts')}</h2>
        {:else if dialogs.open === 'history'}{@html icon('history')}<h2>{t('menu.history')}</h2>
        {:else}{@html icon('info')}<h2>{t('menu.about')}</h2>{/if}
        <span class="grow"></span>
        <button class="icon-btn" title={t('dlg.close')} onclick={close}>{@html icon('x')}</button>
      </div>

      {#if dialogs.open === 'help'}
        <div class="help">
          <nav class="help-nav">
            {#each HELP as h}
              <button class:on={helpTopic === h.id} onclick={() => (helpTopic = h.id)}>{@html icon(h.icon)} {h[L][0]}</button>
            {/each}
            <button onclick={() => (dialogs.open = 'shortcuts')}>{@html icon('keyboard')} {t('menu.shortcuts')}</button>
          </nav>
          <article class="help-body prose">
            {#each HELP.filter((h) => h.id === helpTopic) as h}
              <h3>{h[L][0]}</h3>
              {@html keys(h[L][1]).replaceAll('Strg/⌘', mk()).replaceAll('Ctrl/⌘', mk())}
            {/each}
          </article>
        </div>
      {:else if dialogs.open === 'shortcuts'}
        <div class="modal-body">
          <table class="keys">
            <tbody>
              {#each SHORTCUTS as s}
                <tr><td>{s[L]}</td><td>{#each keys(s.keys).split(' / ') as k, i}{#if i} / {/if}<kbd>{k}</kbd>{/each}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if dialogs.open === 'history'}
        <div class="modal-body history">
          <p class="lead">{INTRO[L]}</p>
          {#each eras as era}
            <h3 class="era">{ERAS[era][L]}</h3>
            <ol class="timeline">
              {#each HISTORY.filter((h) => h.era === era) as h}
                <li class="tl k-{h.tool === 'suite' ? 'suite' : h.tool}">
                  <span class="tl-year">{h.year}</span>
                  <span class="tl-dot">{@html icon(h.tool === 'suite' ? 'home' : h.tool)}</span>
                  <div class="tl-body"><b>{h[L][0]}</b><p>{h[L][1]}</p></div>
                </li>
              {/each}
            </ol>
          {/each}
          <p class="lead outro">{OUTRO[L]}</p>
        </div>
      {:else}
        <div class="modal-body about">
          <img src="/logo-256.png" alt="SlaxxOFFICE" />
          <h1><span>Slaxx</span><b>OFFICE</b></h1>
          <p class="ver">Version {VERSION}</p>
          <p>{L === 'de'
            ? 'Text Editor, Word Editor, Kalkulator und Presenter in einer App – einfach zu bedienen und auf die Basics konzentriert.'
            : 'Text Editor, Word Editor, Calculator and Presenter in one app – easy to use and focused on the basics.'}</p>
          <p class="done">Done by IT-DUMMKOPFEN</p>
          <button class="btn" onclick={() => openExternal('https://github.com/IT-DUMMKOPFEN/SlaxxOFFICE')}>{@html icon('github')} GitHub</button>
          <h3>{L === 'de' ? 'Lizenz' : 'License'}</h3>
          <p class="small">GPL-3.0-or-later. {L === 'de' ? 'SlaxxOFFICE ist freie Software: du darfst sie benutzen, weitergeben und verändern.' : 'SlaxxOFFICE is free software: you may use, share and modify it.'}</p>
          <h3>{L === 'de' ? 'Verwendete Software' : 'Third-party software'}</h3>
          <table class="licenses">
            <tbody>
              {#each THIRD as [name, lic, url]}
                <tr><td>{name}</td><td>{lic}</td><td><button class="linklike" onclick={() => openExternal(url)}>{url.replace('https://', '')}</button></td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  </div>
{/if}
