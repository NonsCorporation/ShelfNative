<script lang="ts">
  import { isLibrarian } from '@/services/librarianService'
  import { HORIZON_ON } from '@/lib/horizon'
  import Icon from './Icon.svelte'
  let { role, horizon = false }: { role?: string; horizon?: boolean } = $props()
</script>

{#if isLibrarian(role)}<span title="Librarian" class="l"><Icon name="library" size={14} /></span>{/if}
{#if horizon && HORIZON_ON}<span title="Horizon" class="gold"><Icon name="horizon" size={14} /></span>{/if}

<style>
  span { display: inline-grid; vertical-align: -2px; flex-shrink: 0; }
  .l { color: #4169e1; }
</style>
