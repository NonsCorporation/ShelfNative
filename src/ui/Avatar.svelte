<script lang="ts">
  import { picture } from '@/lib/native'

  // Someone's picture; without one, the pattern the web version draws for them (boring-avatars' "bauhaus"), so a person
  // looks the same in both.
  let { id, url, name = '', size = 36 }: { id?: number | string; url?: string | null; name?: string; size?: number } = $props()

  const COLORS = ['#6768ab', '#080808', '#4A90A4', '#ff7b00', '#39ff9c', '#E8F0F3']
  let broken = $state('')
  const uid = $props.id()

  const art = $derived.by(() => {
    let h = 0
    for (const c of `user-${id ?? name}`.split('')) h = ((h << 5) - h + c.charCodeAt(0)) | 0
    const n = Math.abs(h)
    const digit = (x: number, d: number) => Math.floor((x / 10 ** d) % 10)
    const unit = (x: number, range: number, d?: number) => (d && digit(x, d) % 2 === 0 ? -(x % range) : x % range)
    return [0, 1, 2, 3].map((i) => ({
      color: COLORS[(n + i) % COLORS.length],
      x: unit(n * (i + 1), 40 - (i + 17), 1),
      y: unit(n * (i + 1), 40 - (i + 17), 2),
      turn: unit(n * (i + 1), 360),
      square: digit(n, 2) % 2 === 0,
    }))
  })
</script>

{#if url && broken !== url}
  <img src={picture(url)} alt={name} width={size} height={size} onerror={() => (broken = url)} />
{:else}
  <svg viewBox="0 0 80 80" width={size} height={size} role="img" aria-label={name}>
    <mask id={uid} maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><rect width="80" height="80" rx="160" fill="#fff" /></mask>
    <g mask="url(#{uid})">
      <rect width="80" height="80" fill={art[0].color} />
      <rect x="10" y="30" width="80" height={art[1].square ? 80 : 10} fill={art[1].color} transform="translate({art[1].x} {art[1].y}) rotate({art[1].turn} 40 40)" />
      <circle cx="40" cy="40" r="16" fill={art[2].color} transform="translate({art[2].x} {art[2].y})" />
      <line x1="0" y1="40" x2="80" y2="40" stroke-width="2" stroke={art[3].color} transform="translate({art[3].x} {art[3].y}) rotate({art[3].turn} 40 40)" />
    </g>
  </svg>
{/if}

<style>
  img, svg { display: block; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
</style>
