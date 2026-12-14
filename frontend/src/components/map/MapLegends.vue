<template>
  <div class="map-legends-container">
    <!-- Overlay-specific legend -->
    <div v-if="activeOverlay === 'environmental' && !overlayNotice" class="map-legend choropleth-legend" aria-label="Bushfire legend">
      <div class="legend-title">Bushfire Activity (2016 - 2025)</div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#9d0208"></span>
        <span>Extreme (&gt; 85th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f94144"></span>
        <span>Very High (70–85th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f3722c"></span>
        <span>High (55–70th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f9c74f"></span>
        <span>Moderate (40–55th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#a7c957"></span>
        <span>Low (25–40th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#52b788"></span>
        <span>Very Low (10–25th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#1e7145"></span>
        <span>Minimal (≤ 10th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#e9ecef"></span>
        <span>No data</span>
      </div>
    </div>

    <div v-else-if="activeOverlay === 'demand' && !overlayNotice" class="map-legend choropleth-legend" aria-label="Demand legend">
      <div class="legend-title">Supply / Demand Ratio</div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#1a7a4a"></span>
        <span>Very High (&gt; 80th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#74c476"></span>
        <span>High (60–80th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f7e07a"></span>
        <span>Medium (40–60th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f4923a"></span>
        <span>Low (20–40th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#d64545"></span>
        <span>Very Low (≤ 20th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#cccccc"></span>
        <span>No data</span>
      </div>
    </div>

    <div v-else-if="activeOverlay === 'crime' && !overlayNotice" class="map-legend choropleth-legend" aria-label="Crime rate legend">
      <div class="legend-title legend-title-spread">
        <span>Crime Rate</span>
        <span class="legend-info" tabindex="0" aria-label="Average normalised offence rate">
          i
          <span class="legend-info-tooltip" role="tooltip">Average normalised offence rate</span>
        </span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#d64545"></span>
        <span>&gt; 15,000</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f4923a"></span>
        <span>7,001 - 15,000</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f7e07a"></span>
        <span>3,001 - 7,000</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#74c476"></span>
        <span>1,001 - 3,000</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#1a7a4a"></span>
        <span>0 - 1,000</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#cccccc"></span>
        <span>No data</span>
      </div>
    </div>

    <div v-else-if="activeOverlay === 'heatrisk' && !overlayNotice" class="map-legend choropleth-legend" aria-label="Heat risk legend">
      <div class="legend-title">Facility Heat Risk</div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#9d0208"></span>
        <span>Very High (&gt; 80th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f3722c"></span>
        <span>High (60–80th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#f9c74f"></span>
        <span>Moderate (40–60th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#52b788"></span>
        <span>Low (20–40th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#1e7145"></span>
        <span>Very Low (≤ 20th pct)</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot" style="background:#adb5bd"></span>
        <span>No score data</span>
      </div>
    </div>

    <!-- Availability legend — always shown -->
    <div class="map-legend" aria-label="Availability legend">
      <div class="legend-title">
        Estimated Availability
        <svg width="11" height="11" viewBox="0 0 16 16" fill="#5e706a" aria-hidden="true">
          <path d="M8 1a5 5 0 0 0-5 5c0 3.5 5 9 5 9s5-5.5 5-9a5 5 0 0 0-5-5zm0 6.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/>
        </svg>
      </div>
      <div class="legend-item">
        <span class="legend-dot legend-likely"></span>
        <span>Likely Available</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot legend-potential"></span>
        <span>Potentially Available</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot legend-constrained"></span>
        <span>Constrained</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot legend-highly-constrained"></span>
        <span>Highly Constrained</span>
      </div>
      <div class="legend-item">
        <span class="legend-dot legend-unavailable"></span>
        <span>Not Provided / Unknown</span>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  activeOverlay: { type: String, default: null },
  overlayNotice: { type: String, default: '' },
})
</script>

<style scoped src="./map-legends.css"></style>
