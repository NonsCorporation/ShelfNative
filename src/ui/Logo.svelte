<script lang="ts">
  import { LOGO, LOGO_BOX, LOGO_SMALL } from '@/lib/logo'

  let { size = 26 }: { size?: number } = $props()
</script>

<svg viewBox="{LOGO_BOX.join(' ')} {LOGO_BOX[2]}" width={size} height={size} fill="currentColor" role="img" aria-label="SomeShelf">
  <path d={size > 24 ? LOGO : LOGO_SMALL} />
</svg>
