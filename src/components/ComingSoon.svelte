<script lang="ts">
  import { t } from '../lib/i18n';
  import { icon } from '../lib/icons';
  import type { Kind } from '../lib/docs.svelte';

  let { kind }: { kind: Exclude<Kind, 'text'> } = $props();
</script>

<div class="soon k-{kind}">
  <div class="soon-card">
    <span class="soon-icon">{@html icon(kind)}</span>
    <h2>{t(('mod.' + kind) as 'mod.word')}</h2>
    <p class="soon-lead">{t(('mod.' + kind + '.desc') as 'mod.word.desc')}</p>
    <h3>{t('soon.title')}</h3>
    <p>{t('soon.text')}</p>
    <p class="soon-list">{t(('soon.' + kind) as 'soon.word')}</p>
  </div>
</div>
