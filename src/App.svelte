<script lang="ts">
  import { onMount } from 'svelte';
  import { settings, toasts, dialogs } from './lib/state.svelte';
  import { t } from './lib/i18n';
  import { icon } from './lib/icons';
  import { docs, ask, newDoc, closeDoc, openPath, activeDoc, activeApi, type Kind } from './lib/docs.svelte';
  import { newMenu, fileMenu, editMenu, textMenu, viewMenu, helpMenu, wordFormatMenu, wordInsertMenu, wordToolsMenu, calcDataMenu, calcInsertMenu, presentSlideMenu, presentInsertMenu, toggleTheme, setLang, handleGlobalKey, quit } from './lib/commands';
  import { startupFiles, onTauriEvent, onFileDrop, smokePath, saveBytes, quitApp, isTauri, clipWrite } from './lib/platform';
  import Dropdown from './components/Dropdown.svelte';
  import StartPage from './components/StartPage.svelte';
  import InfoDialogs from './components/InfoDialogs.svelte';
  import TextEditor from './modules/text/TextEditor.svelte';
  import WordEditor from './modules/word/WordEditor.svelte';
  import CalcEditor from './modules/calc/CalcEditor.svelte';
  import PresentEditor from './modules/present/PresentEditor.svelte';

  const modules: { kind: Kind; key: 'mod.text.short' | 'mod.word.short' | 'mod.calc.short' | 'mod.present.short'; long: 'mod.text' | 'mod.word' | 'mod.calc' | 'mod.present' }[] = [
    { kind: 'text', key: 'mod.text.short', long: 'mod.text' },
    { kind: 'word', key: 'mod.word.short', long: 'mod.word' },
    { kind: 'calc', key: 'mod.calc.short', long: 'mod.calc' },
    { kind: 'present', key: 'mod.present.short', long: 'mod.present' },
  ];

  const current = $derived(docs.list.find((d) => d.id === docs.active));
  /** module that is highlighted in the rail */
  const currentKind = $derived<Kind | null>(current ? current.kind : null);

  function gotoModule(kind: Kind) {
    // last open document of this kind, otherwise a new one (or the module page)
    const last = [...docs.list].reverse().find((d) => d.kind === kind);
    if (last) docs.active = last.id;
    else newDoc(kind);
  }

  $effect(() => {
    document.documentElement.dataset.theme = settings.theme;
  });
  $effect(() => {
    const d = activeDoc();
    document.title = d ? `${d.dirty ? '● ' : ''}${d.title} – SlaxxOFFICE` : 'SlaxxOFFICE';
  });

  onMount(async () => {
    document.documentElement.lang = settings.lang;
    for (const p of await startupFiles()) await openPath(p);
    onTauriEvent<string[]>('slaxx-open-files', async (files) => { for (const f of files) await openPath(f); });
    onTauriEvent('slaxx-close-requested', () => quit());
    onFileDrop(async (paths) => { for (const p of paths) await openPath(p); });

    // CI smoke test: create a text document, run some commands, write the result and quit
    const smoke = await smokePath();
    if (smoke) {
      const result: Record<string, unknown> = { ok: false };
      try {
        newDoc('text');
        await new Promise((r) => setTimeout(r, 400));
        result.editor = !!document.querySelector('.cm-editor');
        result.tabs = docs.list.length;
        // system clipboard through Rust (menus/context menus), pasted into the text editor
        try {
          const probe = 'Slaxx-Zwischenablage ✓ ' + Date.now();
          await clipWrite(probe);
          activeApi()?.exec('paste');
          await new Promise((r) => setTimeout(r, 300));
          const txt = new TextDecoder().decode(await activeApi()!.serialize('txt'));
          result.clipboard = txt.includes(probe);
        } catch (e) { result.clipboard = String(e); }
        newDoc('word');
        await new Promise((r) => setTimeout(r, 600));
        result.word = !!document.querySelector('.word-doc');
        result.tabs = docs.list.length;
        newDoc('calc');
        await new Promise((r) => setTimeout(r, 500));
        result.calc = !!document.querySelector('.calc-module .cells-scroll');
        newDoc('present');
        await new Promise((r) => setTimeout(r, 500));
        result.present = !!document.querySelector('.present-module .stage-slide');
        result.tabs = docs.list.length;
        // bundled dictionaries must be found next to the binary
        const { invoke } = await import('@tauri-apps/api/core');
        const wrong = await invoke<string[]>('spell_check', { lang: 'de', words: ['Haus', 'Hauss'] }).catch((e) => [String(e)]);
        result.spell = wrong.length === 1 && wrong[0] === 'Hauss';
        result.ok = result.clipboard === true && result.spell === true && result.editor === true && result.word === true && result.calc === true && result.present === true && docs.list.length === 4;
      } catch (e) { result.error = String(e); }
      await saveBytes(smoke, new TextEncoder().encode(JSON.stringify(result)));
      await quitApp();
    }
  });

  function onDragOver(e: DragEvent) { if (!isTauri) e.preventDefault(); }
  async function onDrop(e: DragEvent) {
    if (isTauri) return;
    e.preventDefault();
    const { openLoaded } = await import('./lib/docs.svelte');
    for (const f of Array.from(e.dataTransfer?.files ?? [])) openLoaded({ name: f.name, path: null, bytes: new Uint8Array(await f.arrayBuffer()) });
  }
</script>

<svelte:window onkeydown={handleGlobalKey} ondragover={onDragOver} ondrop={onDrop} />

<div id="app" class="k-{currentKind ?? 'start'}">
  <header id="titlebar">
    <div class="brand"><img src="/logo-256.png" alt="" /><span>Slaxx<b>OFFICE</b></span></div>
    <nav class="menubar">
      <Dropdown items={fileMenu}>{#snippet button()}{t('menu.file')}{/snippet}</Dropdown>
      <Dropdown items={editMenu}>{#snippet button()}{t('menu.edit')}{/snippet}</Dropdown>
      {#if current?.kind === 'text'}
        <Dropdown items={textMenu}>{#snippet button()}{t('menu.text')}{/snippet}</Dropdown>
      {:else if current?.kind === 'word'}
        <Dropdown items={wordInsertMenu}>{#snippet button()}{t('menu.insert')}{/snippet}</Dropdown>
        <Dropdown items={wordFormatMenu}>{#snippet button()}{t('menu.format')}{/snippet}</Dropdown>
        <Dropdown items={wordToolsMenu}>{#snippet button()}{t('menu.tools')}{/snippet}</Dropdown>
      {:else if current?.kind === 'calc'}
        <Dropdown items={calcInsertMenu}>{#snippet button()}{t('menu.insert')}{/snippet}</Dropdown>
        <Dropdown items={calcDataMenu}>{#snippet button()}{t('menu.data')}{/snippet}</Dropdown>
      {:else if current?.kind === 'present'}
        <Dropdown items={presentInsertMenu}>{#snippet button()}{t('menu.insert')}{/snippet}</Dropdown>
        <Dropdown items={presentSlideMenu}>{#snippet button()}{t('menu.slide')}{/snippet}</Dropdown>
      {/if}
      <Dropdown items={viewMenu}>{#snippet button()}{t('menu.view')}{/snippet}</Dropdown>
      <Dropdown items={helpMenu}>{#snippet button()}{t('menu.help')}{/snippet}</Dropdown>
    </nav>
    <span class="grow"></span>
    <div class="seg" title={t('menu.language')}>
      <button class:on={settings.lang === 'de'} onclick={() => setLang('de')}>DE</button>
      <button class:on={settings.lang === 'en'} onclick={() => setLang('en')}>EN</button>
    </div>
    <button class="theme-toggle" title={t('menu.theme')} onclick={toggleTheme}>
      <span class="tt-knob">{@html icon(settings.theme === 'dark' ? 'moon' : 'sun')}</span>
    </button>
  </header>

  <div id="main">
    <aside id="rail">
      <button class="rail-btn k-start" class:on={docs.active === 0} onclick={() => (docs.active = 0)} title={t('mod.start')}>
        {@html icon('home')}<span>{t('mod.start')}</span>
      </button>
      <div class="rail-sep"></div>
      {#each modules as m}
        <button class="rail-btn k-{m.kind}" class:on={currentKind === m.kind} onclick={() => gotoModule(m.kind)} title={t(m.long)}>
          {@html icon(m.kind)}<span>{t(m.key)}</span>
        </button>
      {/each}
      <span class="grow"></span>
      <button class="rail-btn small" onclick={() => (dialogs.open = 'history')} title={t('menu.history')}>{@html icon('history')}</button>
      <button class="rail-btn small" onclick={() => (dialogs.open = 'help')} title={t('menu.helpTopics')}>{@html icon('help')}</button>
      <button class="rail-btn small" onclick={() => (dialogs.open = 'info')} title={t('menu.about')}>{@html icon('info')}</button>
    </aside>

    <section id="workspace">
      {#if docs.list.length}
        <div id="tabs" role="tablist">
          {#each docs.list as d (d.id)}
            <div class="tab k-{d.kind}" class:on={d.id === docs.active} role="tab" tabindex="0" aria-selected={d.id === docs.active}
              title={d.path ?? d.title}
              onclick={() => (docs.active = d.id)}
              onkeydown={(e) => e.key === 'Enter' && (docs.active = d.id)}
              onauxclick={(e) => e.button === 1 && closeDoc(d.id)}>
              <span class="tab-icon">{@html icon(d.kind)}</span>
              <span class="tab-title">{d.title}</span>
              <button class="tab-close" class:dirty={d.dirty} title={t('menu.close')} onclick={(e) => { e.stopPropagation(); closeDoc(d.id); }}>
                <span class="dot">●</span>{@html icon('x')}
              </button>
            </div>
          {/each}
          <Dropdown items={newMenu} cls="tab-new" title={t('menu.new')}>
            {#snippet button()}{@html icon('plus')}{/snippet}
          </Dropdown>
        </div>
      {/if}

      <div id="content">
        {#each docs.list as d (d.id)}
          <div class="doc-pane" class:hidden={d.id !== docs.active}>
            {#if d.kind === 'text'}<TextEditor doc={d} active={d.id === docs.active} />
            {:else if d.kind === 'word'}<WordEditor doc={d} active={d.id === docs.active} />
            {:else if d.kind === 'calc'}<CalcEditor doc={d} active={d.id === docs.active} />
            {:else if d.kind === 'present'}<PresentEditor doc={d} active={d.id === docs.active} />{/if}
          </div>
        {/each}
        {#if docs.active === 0}
          <StartPage />
        {/if}
      </div>
    </section>
  </div>

  <InfoDialogs />

  {#if ask.open}
    <div class="modal-back">
      <div class="modal small" role="alertdialog" aria-modal="true">
        <div class="modal-head"><h2>{ask.title}</h2></div>
        <div class="modal-body">
          {#if ask.input !== null}
            <label class="prompt-label">{ask.text}
              <!-- svelte-ignore a11y_autofocus -->
              <input class="prompt-input" type="text" bind:value={ask.input} autofocus onkeydown={(e) => e.key === 'Enter' && ask.resolve?.('ok')} />
            </label>
          {:else}<p>{ask.text}</p>{/if}
        </div>
        <div class="modal-foot">
          {#each ask.buttons as b}
            <button class="btn" class:primary={b.primary} class:danger={b.danger} onclick={() => ask.resolve?.(b.id)}>{b.label}</button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <div class="toasts">
    {#each toasts as to (to.id)}
      <div class="toast {to.kind}">{to.text}</div>
    {/each}
  </div>
</div>
