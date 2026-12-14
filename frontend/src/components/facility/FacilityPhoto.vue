<script setup>
import { computed, ref } from 'vue'
import communityCarePhoto from '../../assets/care-photo-community.webp'
import homeCarePhoto from '../../assets/care-photo-home.webp'
import residentialLoungePhoto from '../../assets/care-photo-residential-lounge.webp'
import residentialSittingRoomPhoto from '../../assets/care-photo-residential-sitting-room.webp'
import restorativeCarePhoto from '../../assets/care-photo-restorative.webp'

const props = defineProps({
  facility: { type: Object, required: true },
  loading: { type: String, default: 'lazy' },
})

const failedSrc = ref(null)
const photo = computed(() => props.facility.image || '')
const hasFacilityPhoto = computed(() => photo.value && failedSrc.value !== photo.value)

// Free stock photos licensed by Pexels. Photo IDs are recorded with the category.
const representativePhoto = computed(() => {
  const careType = (props.facility.careType || '').toLowerCase()
  if (careType.includes('residential')) {
    const idPrefix = String(props.facility.id).split('-')[0]
    return Number.parseInt(idPrefix, 16) % 2 === 1
      ? residentialLoungePhoto // Pexels 11593473, Curtis Adams
      : residentialSittingRoomPhoto // Pexels 4846427, Rachel Claire
  }
  if (careType.includes('home')) return homeCarePhoto // Pexels 40317064, Karolina
  if (careType.includes('restorative') || careType.includes('transition')) {
    return restorativeCarePhoto // Pexels 4959808, Kseniia Lopyreva
  }
  return communityCarePhoto // Pexels 6640060, Gutjahr Aleksandr
})
</script>

<template>
  <div class="facility-photo" :class="{ 'facility-photo--representative': !hasFacilityPhoto }">
    <img
      v-if="hasFacilityPhoto"
      :key="photo"
      :src="photo"
      :alt="facility.name"
      :loading="loading"
      @error="failedSrc = $event.currentTarget.getAttribute('src')"
    />
    <template v-else>
      <img :src="representativePhoto" alt="" :loading="loading" />
      <span class="facility-photo-label">Representative photo</span>
    </template>
  </div>
</template>

<style scoped>
.facility-photo {
  position: relative;
  overflow: hidden;
  background: #e4ebe4;
}

.facility-photo img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.facility-photo-label {
  position: absolute;
  inset-inline-start: .45rem;
  bottom: .45rem;
  max-width: calc(100% - .9rem);
  padding: .2rem .45rem;
  border-radius: .35rem;
  background: #20372e;
  color: #fff;
  font-size: max(10px, .65rem);
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}
</style>
