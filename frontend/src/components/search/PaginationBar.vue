<template>
  <nav v-if="totalPages > 1" class="pagination" aria-label="Pagination">

    <!-- 上一頁 -->
    <button
      type="button"
      aria-label="Previous page"
      :disabled="currentPage === 1"
      @click="changePage(currentPage - 1)"
    >
      ‹
    </button>

    <span v-if="visiblePages[0] > 1" aria-hidden="true">...</span>

    <button
      v-for="page in visiblePages"
      :key="page"
      type="button"
      :aria-label="`Page ${page}`"
      :aria-current="page === currentPage ? 'page' : undefined"
      :class="{ 'active-page': page === currentPage }"
      @click="changePage(page)"
    >
      {{ page }}
    </button>

    <span v-if="visiblePages[visiblePages.length - 1] < totalPages" aria-hidden="true">
      ...
    </span>

    <button
      type="button"
      aria-label="Next page"
      :disabled="currentPage === totalPages"
      @click="changePage(currentPage + 1)"
    >
      ›
    </button>

  </nav>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  currentPage: Number,
  pageSize: Number,
  total: Number
})

const emit = defineEmits(['page-change'])

const totalPages = computed(() => {
  return Math.ceil(props.total / props.pageSize)
})

const visiblePages = computed(() => {
  const visibleCount = Math.min(totalPages.value, 9)
  const centeredStart = props.currentPage - Math.floor(visibleCount / 2)
  const start = Math.max(1, Math.min(centeredStart, totalPages.value - visibleCount + 1))
  return Array.from({ length: visibleCount }, (_, index) => start + index)
})

function changePage(page) {
  if (page < 1 || page > totalPages.value) return
  emit('page-change', page)
}
</script>

<style scoped>
.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 10px;
  margin-top: 28px;
  flex-wrap: wrap;
}

.pagination button {
  min-width: 44px;
  height: 44px;
  padding: 0 12px;
  border: 1px solid #d8d2c8;
  background: white;
  border-radius: 999px;
  cursor: pointer;
  font-size: 16px;
  font-weight: 500;
  color: #5f6d67;   
  display: flex;
  align-items: center;
  justify-content: center;
}

.pagination button:hover {
  border-color: #8fa298;
}

.pagination button.active-page {
  background: #5d776d;
  color: white;
  border-color: #5d776d;
}

.pagination button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.pagination span {
  color: #5f6d67;
  font-size: 18px;
  padding: 0 4px;
}
</style>
