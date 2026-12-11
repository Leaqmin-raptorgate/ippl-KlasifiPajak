<script setup lang="ts">
/**
 * Route shell.
 *
 * Marketing and sign-in render bare. Everything else sits inside the workspace
 * shell, which is the only place the navigation chrome exists.
 */
import { computed } from "vue";
import { useRoute } from "vue-router";
import AppShell from "@/components/app/AppShell.vue";

const route = useRoute();
const bare = computed(() => route.meta.bare === true);
</script>

<template>
  <RouterView v-if="bare" v-slot="{ Component, route: slotRoute }">
    <div :key="slotRoute.path" class="route-stage">
      <component :is="Component" />
    </div>
  </RouterView>
  <AppShell v-else />
</template>
