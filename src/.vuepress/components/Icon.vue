<script setup>
defineProps({ name: String, size: { type: Number, default: 20 } })
const paths = {
  search: 'M19 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Zm-2.5 6.1L22 22',
  moon: 'M20.9 13.3A9.1 9.1 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2M12 21v2M1 12h2m18 0h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5m13-13L20 4',
  rss: 'M4 4a16 16 0 0 1 16 16M4 10a10 10 0 0 1 10 10M6.5 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'M12 4v16m-6-6 6 6 6-6',
  close: 'M5 5l14 14M5 19 19 5',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  link: 'M10 13a5 5 0 0 0 7 .1l3.4-3.5a5 5 0 1 0-7-7L11 5M14 11a5 5 0 0 0-7-.1l-3.4 3.5a5 5 0 1 0 7 7L13 19',
}
</script>
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path v-if="name === 'github'" fill="currentColor" stroke="none" d="M12 .6a11.7 11.7 0 0 0-3.7 22.8c.6.1.8-.25.8-.57v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.34-1.3-1.7-1.3-1.7-1.1-.72.1-.7.1-.7 1.2.08 1.8 1.2 1.8 1.2 1.03 1.8 2.7 1.3 3.4 1 .1-.76.4-1.3.75-1.6-2.6-.29-5.34-1.3-5.34-5.8 0-1.3.45-2.3 1.2-3.14-.12-.3-.5-1.5.12-3.1 0 0 1-.32 3.23 1.2a11.3 11.3 0 0 1 5.88 0c2.24-1.52 3.23-1.2 3.23-1.2.64 1.6.24 2.8.12 3.1.75.83 1.2 1.84 1.2 3.14 0 4.5-2.74 5.5-5.36 5.8.42.37.8 1.08.8 2.18v3.23c0 .32.2.68.8.57A11.7 11.7 0 0 0 12 .6Z"/>
    <path v-else :d="paths[name]" />
  </svg>
</template>
