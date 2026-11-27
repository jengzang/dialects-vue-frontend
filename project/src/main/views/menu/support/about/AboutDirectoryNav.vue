<template>
  <button
    ref="toggleEl"
    type="button"
    class="directory-nav-toggle glass-button"
    data-directory-nav-toggle
    :aria-expanded="open"
    :aria-controls="navId"
    @click="open = !open"
  >{{ label }}</button>
  <nav
    :id="navId"
    ref="navEl"
    class="directory-nav glass-panel"
    :class="{ 'is-open': open }"
    :aria-label="label || undefined"
  >
    <button
      v-for="section in sections"
      :key="section.id"
      type="button"
      class="directory-nav-item"
      :data-directory-nav-item="section.id"
      :aria-label="section.label"
      :aria-current="activeSection === section.id ? 'location' : undefined"
      :title="section.label"
      @click="jumpToSection(section.id)"
    >
      <span class="directory-nav-label">{{ section.label }}</span>
      <span class="directory-nav-dot" aria-hidden="true"></span>
    </button>
  </nav>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  sections: {
    type: Array,
    required: true,
  },
  label: {
    type: String,
    default: '',
  },
})

const navId = `${useId()}-directory`
const navEl = ref(null)
const toggleEl = ref(null)
const open = ref(false)
const activeSection = ref(props.sections[0]?.id ?? '')

function handlePointerDown(event) {
  if (navEl.value?.contains(event.target) || toggleEl.value?.contains(event.target)) return
  open.value = false
}

watch(open, (value) => {
  if (value) document.addEventListener('pointerdown', handlePointerDown, true)
  else document.removeEventListener('pointerdown', handlePointerDown, true)
})

function jumpToSection(id) {
  document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  activeSection.value = id
  open.value = false
}

function updateActiveSection() {
  const threshold = window.innerHeight * 0.35
  for (const section of props.sections) {
    const target = document.getElementById(section.id)
    if (target && target.getBoundingClientRect().top <= threshold) {
      activeSection.value = section.id
    } else {
      break
    }
  }
}

onMounted(() => window.addEventListener('scroll', updateActiveSection, { passive: true, capture: true }))
onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateActiveSection, true)
  document.removeEventListener('pointerdown', handlePointerDown, true)
})
</script>

<style scoped lang="scss">
@use '@/styles/global/mixins' as *;

.directory-nav {
  position: fixed;
  top: 50%;
  right: calc(1rem + env(safe-area-inset-right, 0px));
  z-index: 1600;
  width: auto;
  max-height: 80dvh;
  padding: 0.35rem;
  transform: translateY(-50%);
}

.directory-nav-item {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 2.25rem;
  padding: 0.3rem;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-medium);
  font: inherit;
  text-align: right;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease;

  &:hover,
  &:focus-visible,
  &[aria-current='location'] {
    color: var(--color-primary);
  }

  &:hover,
  &:focus-visible {
    background: rgba(var(--color-primary-rgb), 0.08);
  }

  &[aria-current='location'] {
    background: rgba(var(--color-primary-rgb), 0.12);
    font-weight: 600;
  }
}

.directory-nav-label {
  @include text-truncate;
  position: absolute;
  right: 2.55rem;
  max-width: 0;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: var(--surface-glass-floating-strong, var(--surface-glass-floating));
  @include glass-blur(14px, 160%);
  box-shadow: 0 6px 18px rgba(var(--color-shadow-rgb), 0.14);
  font-size: var(--font-size-13);
  line-height: 1.35;
  opacity: 0;
  transform: translateX(4px);
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.directory-nav-item:hover .directory-nav-label,
.directory-nav-item:focus-visible .directory-nav-label,
.directory-nav-item[aria-current='location'] .directory-nav-label {
  max-width: 12rem;
  padding: 0.35rem 0.65rem;
  border-color: var(--glass-highlight, var(--glass-60));
  opacity: 1;
  transform: translateX(0);
}

.directory-nav-dot {
  flex: 0 0 auto;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: var(--radius-pill);
  background: var(--color-primary-border);
  transition: background-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.directory-nav-item[aria-current='location'] .directory-nav-dot {
  background: var(--color-primary);
  transform: scale(1.25);
  box-shadow: 0 0 0 3px rgba(var(--color-primary-rgb), 0.18);
}

.directory-nav-toggle {
  display: none;
}

:global([data-directory-nav-target]) {
  scroll-margin-top: 7rem;
}

@media (max-aspect-ratio: 1 / 1) {
  .directory-nav-toggle {
    display: block;
    position: fixed;
    left: calc(1rem + env(safe-area-inset-left, 0px));
    bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
    z-index: 1601;
  }

  .directory-nav {
    display: none;
    top: auto;
    right: auto;
    left: calc(1rem + env(safe-area-inset-left, 0px));
    bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));
    width: min(16rem, calc(100vw - 2rem));
    max-height: 65dvh;
    padding: 0.5rem;
    overflow-y: auto;
    transform: none;

    &.is-open {
      display: block;
    }
  }

  .directory-nav-label {
    position: static;
    flex: 1;
    max-width: none;
    padding: 0;
    border: 0;
    background: transparent;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
    box-shadow: none;
    font-size: var(--font-size-15);
    line-height: 1.4;
    opacity: 1;
    transform: none;
    transition: none;
  }

  .directory-nav-item {
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 2.625rem;
    padding: 0.5rem 0.75rem;
    text-align: left;

    &:hover:not([aria-current='location']) {
      background: transparent;
      color: var(--text-medium);
    }
  }

  .directory-nav-item:hover .directory-nav-label,
  .directory-nav-item:focus-visible .directory-nav-label,
  .directory-nav-item[aria-current='location'] .directory-nav-label {
    max-width: none;
    padding: 0;
    border-color: transparent;
  }
}

@media (prefers-reduced-motion: reduce) {
  .directory-nav-item,
  .directory-nav-label,
  .directory-nav-dot {
    transition: none;
  }
}
</style>
