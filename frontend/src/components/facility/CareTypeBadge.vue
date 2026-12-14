<script setup>
import { computed } from 'vue'

const props = defineProps({
  careType: { type: String, default: '' },
})

const careTypeClass = computed(() => {
  const type = (props.careType || '').toLowerCase()

  if (type.includes('residential')) return 'tag-residential'
  if (type.includes('home care') || type.includes('hcp')) return 'tag-home-care'
  if (type.includes('transition')) return 'tag-transition'
  if (type.includes('restorative') || type.includes('strc')) return 'tag-restorative'
  if (type.includes('multi-purpose')) return 'tag-multi-purpose'
  if (type.includes('aboriginal') || type.includes('torres strait')) return 'tag-indigenous'

  return ''
})
</script>

<template>
  <span v-if="careType" class="tag-chip" :class="careTypeClass">{{ careType }}</span>
</template>

<style scoped>
.tag-chip {
  display: inline-block;
  max-width: 100%;
  background: #eef5ef;
  color: #4f6f60;
  border-radius: 999px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.1;
}

.tag-residential { background: #e4efe8; color: #376c57; }
.tag-home-care { background: #e7eff5; color: #416987; }
.tag-transition { background: #f0ebf9; color: #6752a1; }
.tag-restorative { background: #f7eadf; color: #9a6228; }
.tag-multi-purpose { background: #ecefe7; color: #617053; }
.tag-indigenous { background: #f3e8dc; color: #8a5931; }
</style>
