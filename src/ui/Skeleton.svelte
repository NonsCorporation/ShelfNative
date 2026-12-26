<script lang="ts">
  // The shape of what is loading: `covers` a shelf, `rows` a list, `cards` posts.
  let { kind = 'rows', count = 6 }: { kind?: 'covers' | 'rows' | 'cards'; count?: number } = $props()
</script>

<div class={kind} class:covers={kind === 'covers'} aria-hidden="true">
  {#each { length: count } as _, i (i)}
    {#if kind === 'covers'}<div><b class="c"></b><b class="l"></b><b class="s"></b></div>
    {:else if kind === 'rows'}<div class="r"><b class="t"></b><div class="grow"><b class="l"></b><b class="s"></b></div></div>
    {:else}<div class="k"><div class="r"><b class="a"></b><div class="grow"><b class="l"></b><b class="s"></b></div></div><b class="p"></b></div>{/if}
  {/each}
</div>

<style>
  .rows, .cards { display: flex; flex-direction: column; gap: 1rem; }
  b { display: block; border-radius: 6px; background: linear-gradient(90deg, var(--fill) 25%, color-mix(in srgb, var(--fg) 12%, transparent) 50%, var(--fill) 75%) 0 0 / 200% 100%; animation: shimmer 1.6s linear infinite; }
  .c { aspect-ratio: 2 / 3; border-radius: 9px; }
  .l { height: 12px; width: 70%; margin-top: 10px; }
  .s { height: 10px; width: 40%; margin-top: 7px; }
  .r { display: flex; gap: 0.9rem; align-items: center; }
  .t { width: 44px; height: 64px; }
  .a { width: 40px; height: 40px; border-radius: 50%; }
  .k { padding: 1.1rem; border-radius: 18px; background: var(--card); }
  .p { height: 90px; margin-top: 14px; border-radius: 12px; }
</style>
