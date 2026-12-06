<template>
  <section>
    <h1 class="page-title">常见问答</h1>
    <p class="lead">用大白话解释水文名词和防汛注意事项。</p>

    <div v-if="loading">
      <div v-for="n in 4" :key="n" class="faq-item">
        <div style="padding: 14px 16px">
          <div class="skeleton sk-line" style="width: 45%"></div>
        </div>
      </div>
    </div>

    <template v-else>
      <div v-for="(f, i) in items" :key="f.id" class="faq-item">
        <button class="faq-q" type="button" :aria-expanded="open === i" @click="toggle(i)">
          <span>{{ f.title }}</span>
          <span class="chev">{{ open === i ? '−' : '+' }}</span>
        </button>
        <div v-show="open === i" class="faq-a">{{ f.body }}</div>
      </div>
      <div v-if="!items.length" class="empty">暂无问答内容。</div>
    </template>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { usePortalStore } from '@/stores/portal.js'

const portal = usePortalStore()
const items = ref([])
const loading = ref(true)
const open = ref(0)

function toggle(i) {
  open.value = open.value === i ? -1 : i
}

onMounted(async () => {
  try {
    await portal.fetchFaqs()
    items.value = portal.faqs
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.chev {
  font-size: 20px;
  color: var(--brand);
  flex: none;
}
</style>
