<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { GameCallbacks, GameHandle } from '../game/types';

const props = defineProps<{ callbacks: GameCallbacks }>();
const emit = defineEmits<{ ready: [handle: GameHandle] }>();
const container = ref<HTMLDivElement | null>(null);
let handle: GameHandle | null = null;

onMounted(async () => {
  if (!container.value) return;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const { createGame } = await import('../game/createGame');
  if (!container.value) return;
  handle = createGame(container.value, props.callbacks);
  container.value.addEventListener('ready', () => { if (handle) emit('ready', handle); }, {once: true});
});

onBeforeUnmount(() => handle?.destroy());
</script>

<template>
  <div ref="container" class="game-canvas" role="application" aria-label="Игровое поле платформера" />
</template>
