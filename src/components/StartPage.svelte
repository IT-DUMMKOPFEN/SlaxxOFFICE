<script lang="ts">
  import { t } from '../lib/i18n';
  import { icon } from '../lib/icons';
  import { settings, persist } from '../lib/state.svelte';
  import { newDoc, openDialog, openPath, ready, type Kind } from '../lib/docs.svelte';
  import { baseName } from '../lib/platform';

  const kinds: Kind[] = ['text', 'word', 'calc', 'present'];
  const shortcut = (k: Kind) => ({ text: 'mod.text', word: 'mod.word', calc: 'mod.calc', present: 'mod.present' })[k] as 'mod.text';
</script>

<div class="start">
  <div class="start-inner">
    <div class="start-hero">
      <img src="/logo-256.png" alt="SlaxxOFFICE" />
      <div>
        <h1><span>Slaxx</span><b>OFFICE</b></h1>
        <p>{t('app.tagline')}</p>
      </div>
    </div>

    <h2>{t('start.new')}</h2>
    <div class="start-cards">
      {#each kinds as k}
        <button class="start-card k-{k}" onclick={() => newDoc(k)}>
          <span class="sc-icon">{@html icon(k)}</span>
          <span class="sc-title">{t(shortcut(k))}{#if !ready[k]}<em class="soon-badge">{settings.lang === 'de' ? 'bald' : 'soon'}</em>{/if}</span>
          <span class="sc-desc">{t((shortcut(k) + '.desc') as 'mod.text.desc')}</span>
        </button>
      {/each}
    </div>

    <div class="start-row">
      <div class="start-col">
        <h2>{t('start.recent')}</h2>
        {#if settings.recent.length}
          <ul class="recent">
            {#each settings.recent as r}
              <li>
                <button class="recent-item k-{r.kind}" onclick={() => openPath(r.path)} title={r.path}>
                  <span class="ri-icon">{@html icon(r.kind)}</span>
                  <span class="ri-name">{baseName(r.path)}</span>
                  <span class="ri-path">{r.path}</span>
                </button>
                <button class="icon-btn tiny" title="✕" onclick={() => { settings.recent = settings.recent.filter((x) => x.path !== r.path); persist(); }}>{@html icon('x')}</button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="muted">{t('start.noRecent')}</p>
        {/if}
      </div>
      <div class="start-col narrow">
        <button class="btn primary big" onclick={() => openDialog()}>{@html icon('open')} {t('start.open')}</button>
        <p class="muted small">{t('start.formats')}</p>
        <p class="muted small">{t('start.drop')}</p>
      </div>
    </div>
  </div>
</div>
