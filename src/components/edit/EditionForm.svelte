<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '@/state/i18n.svelte'
  import { failed } from '@/state/app.svelte'
  import { librarianService, type Edition } from '@/services/librarianService'
  import Icon from '@/ui/Icon.svelte'
  import CoverField from './CoverField.svelte'
  import LanguageSelect from './LanguageSelect.svelte'

  let { edition: e = {}, label, onsave, oncancel }: { edition?: Partial<Edition>; label: string; onsave: (e: Partial<Edition>) => Promise<unknown>; oncancel: () => void } = $props()
  // The three letters some sources write, as the two we do.
  const TWO: Record<string, string> = { eng: 'en', rus: 'ru', ger: 'de', fre: 'fr', fra: 'fr', spa: 'es', ita: 'it', por: 'pt', pol: 'pl', ukr: 'uk', rum: 'ro', ron: 'ro', nld: 'nl', dut: 'nl', swe: 'sv', ces: 'cs', cze: 'cs', hun: 'hu', tur: 'tr', jpn: 'ja', chi: 'zh', zho: 'zh', kor: 'ko', ara: 'ar', heb: 'he', lat: 'la' }
  const two = (l = '') => TWO[l.trim().toLowerCase()] ?? l.trim().toLowerCase()
  let f = $state(untrack(() => ({ title: e.title ?? '', publisher: e.publisher ?? '', language: two(e.language), year: e.published_year ? String(e.published_year) : '', pages: e.pages ? String(e.pages) : '', isbn: e.isbn13 || e.isbn10 || '', cover: e.cover_url ?? '', text: e.description ?? '' })))
  let busy = $state(false)
  let finding = $state(false)
  const isbn = $derived(f.isbn.replace(/[^0-9Xx]/g, ''))
  async function fill() {
    if (!isbn) return
    finding = true
    await librarianService.lookupEdition(isbn).then((g) => {
      if (!g) return failed(new Error(t('isbnNotFound')))
      f = { ...f, title: g.title || f.title, publisher: g.publisher || f.publisher, language: g.language ? two(g.language) : f.language, year: g.published_year ? String(g.published_year) : f.year, pages: g.pages ? String(g.pages) : f.pages, isbn: g.isbn13 || g.isbn10 || f.isbn, cover: g.cover_url || f.cover }
    }, failed)
    finding = false
  }
  async function save(ev: SubmitEvent) {
    ev.preventDefault()
    busy = true
    await onsave({ title: f.title || undefined, publisher: f.publisher || undefined, language: f.language || undefined, published_year: parseInt(f.year) || undefined, pages: parseInt(f.pages) || undefined, isbn13: isbn.length === 13 ? isbn : undefined, isbn10: isbn.length === 10 ? isbn : undefined, cover_url: f.cover || undefined, description: f.text.trim() || undefined })
    busy = false
  }
</script>

<form class="card col" onsubmit={save}>
  <label class="field"><span>{t('editionTitle')}</span><input class="input" bind:value={f.title} /></label>
  <label class="field"><span>ISBN</span><span class="row"><input class="input grow" inputmode="numeric" bind:value={f.isbn} onkeydown={(x) => { if (x.key === 'Enter') { x.preventDefault(); void fill() } }} /><button type="button" class="btn small" disabled={!isbn || finding} onclick={fill}><Icon name="sparkles" size={15} />{t(finding ? 'looking' : 'autofill')}</button></span></label>
  <div class="two">
    <label class="field"><span>{t('publisher')}</span><input class="input" bind:value={f.publisher} /></label>
    <div class="field"><span>{t('language')}</span><LanguageSelect bind:value={f.language} empty="—" /></div>
    <label class="field"><span>{t('publishedYear')}</span><input class="input" inputmode="numeric" bind:value={f.year} /></label>
    <label class="field"><span>{t('pages')}</span><input class="input" inputmode="numeric" bind:value={f.pages} /></label>
  </div>
  <CoverField bind:value={f.cover} />
  <label class="field"><span>{t('editionDescription')}</span><textarea class="input" rows="3" bind:value={f.text}></textarea></label>
  <div class="row end"><button type="button" class="btn ghost" onclick={oncancel}>{t('cancel')}</button><button class="btn primary" disabled={busy}>{label}</button></div>
</form>

<style>.two { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; }</style>
