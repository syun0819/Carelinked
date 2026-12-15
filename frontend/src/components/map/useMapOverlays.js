import { ref, watch } from 'vue'
import L from 'leaflet'
import { getHeatmapDemand, getHeatmapBushfire, getHeatmapCrime, getHeatmapLgaBoundaries, getHeatmapHeatRisk } from '../../services/facilitiesApi'
import { escapeHtml } from './escapeHtml'

export function useMapOverlays(getMap) {
  let choroplethLayer = null
  let lgaGeoJson = null
  let heatRiskLayer = null
  let heatRiskCache = null
  let bushfireCache = null
  const crimeCache = new Map()

  const activeOverlay = ref(null)
  const overlayLoading = ref(false)
  const overlayNotice = ref('')
  const selectedCrimeYear = ref(null)
  const crimeYears = ref([])

  function removeCurrentOverlay() {
    if (choroplethLayer) { getMap()?.removeLayer(choroplethLayer); choroplethLayer = null }
    if (heatRiskLayer) { getMap()?.removeLayer(heatRiskLayer); heatRiskLayer = null }
  }

  function normalizeLgaName(value) {
    return String(value || '')
      .toUpperCase()
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\b(RURAL CITY|REGIONAL CITY|CITY|SHIRE|BOROUGH|MUNICIPALITY|COUNCIL)\b/g, ' ')
      .replace(/\b(RC|C|S|B)\b/g, ' ')
      .replace(/[^A-Z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function getFeatureLgaName(feature) {
    return (
      feature.properties.lga_name ||
      feature.properties.lga_name_2021 ||
      feature.properties.LGA_NAME ||
      ''
    )
  }

  async function loadLgaBoundaries() {
    return lgaGeoJson ?? (lgaGeoJson = await getHeatmapLgaBoundaries())
  }

  async function loadCrimeHeatmapData(year = selectedCrimeYear.value) {
    const cacheKey = year || 'latest'
    if (crimeCache.has(cacheKey)) {
      return crimeCache.get(cacheKey)
    }

    const data = await getHeatmapCrime(year ? { year } : {})
    if (Array.isArray(data.available_years)) {
      crimeYears.value = data.available_years
    } else if (data.year != null && !crimeYears.value.includes(data.year)) {
      crimeYears.value = [data.year, ...crimeYears.value].sort((a, b) => b - a)
    }
    if (data.year != null && selectedCrimeYear.value !== data.year && year == null) {
      selectedCrimeYear.value = data.year
    }

    crimeCache.set(data.year ?? cacheKey, data)
    if (cacheKey === 'latest' && data.year != null) {
      crimeCache.set(cacheKey, data)
    }
    return data
  }

  function renderCrimeOverlay(geojson, apiData) {
    const rateMap = Object.fromEntries(
      apiData.results.map(r => [normalizeLgaName(r.lga_name), r.adjusted_rate])
    )
    const formatRate = rate => (
      rate == null
        ? 'No data'
        : Number(rate).toLocaleString(undefined, { maximumFractionDigits: 2 })
    )

    choroplethLayer = L.geoJSON(geojson, {
      style(feature) {
        const key = normalizeLgaName(getFeatureLgaName(feature))
        const rate = rateMap[key]
        const fill =
          rate == null ? '#e0e0e0'
          : rate > 15000 ? '#d64545'
          : rate > 7000 ? '#f4923a'
          : rate > 3000 ? '#f7e07a'
          : rate > 1000  ? '#74c476'
          : '#1a7a4a'
        return { fillColor: fill, fillOpacity: 0.55, color: '#888', weight: 0.5 }
      },
      onEachFeature(feature, layer) {
        const key = normalizeLgaName(getFeatureLgaName(feature))
        const rate = rateMap[key]
        layer.bindTooltip(
          `<b>${escapeHtml(getFeatureLgaName(feature))}</b><br>Rate: ${formatRate(rate)}`,
          { sticky: true }
        )
      },
    })
    choroplethLayer.addTo(getMap())
    choroplethLayer.bringToBack()
  }

  async function toggleOverlay(name) {
    if (!getMap() || overlayLoading.value) return

    if (activeOverlay.value === name) {
      activeOverlay.value = null
      overlayNotice.value = ''
      removeCurrentOverlay()
      return
    }

    overlayLoading.value = true
    removeCurrentOverlay()
    activeOverlay.value = name
    overlayNotice.value = ''

    try {
      if (name === 'demand') {
        const [geojson, apiData] = await Promise.all([loadLgaBoundaries(), getHeatmapDemand()])

        if (!getMap() || activeOverlay.value !== name) return

        const byCode = new Map(apiData.results.filter(row => row.lga_code)
          .map(row => [String(row.lga_code), row]))
        const byName = new Map(apiData.results.filter(row => !row.lga_code)
          .map(row => [normalizeLgaName(row.lga_name), row]))
        const demandForFeature = feature => byCode.get(String(feature.properties.lga_code ?? feature.properties.lga_code_2021))
          ?? byName.get(normalizeLgaName(getFeatureLgaName(feature)))
        const validRatios = apiData.results.map(r => r.ratio).filter(v => v != null)
        const averageAreaRatio = validRatios.length
          ? validRatios.reduce((a, b) => a + b, 0) / validRatios.length
          : null
        const sorted = validRatios.slice().sort((a, b) => a - b)
        const pct = p => sorted[Math.floor(p * sorted.length)] ?? 0
        const [p20, p40, p60, p80] = [0.2, 0.4, 0.6, 0.8].map(pct)

        choroplethLayer = L.geoJSON(geojson, {
          style(feature) {
            const ratio = demandForFeature(feature)?.ratio
            const fill =
              ratio == null ? '#cccccc'
              : ratio > p80 ? '#1a7a4a'
              : ratio > p60 ? '#74c476'
              : ratio > p40 ? '#f7e07a'
              : ratio > p20 ? '#f4923a'
              : '#d64545'
            return { fillColor: fill, fillOpacity: 0.55, color: '#888', weight: 0.5 }
          },
          onEachFeature(feature, layer) {
            const d = demandForFeature(feature)
            const lgaName = escapeHtml(getFeatureLgaName(feature))
            if (!d) {
              layer.bindTooltip(`<b>${lgaName}</b><br>No data`, { sticky: true })
              return
            }
            const ratioLabel = d.ratio != null ? d.ratio.toFixed(2) : 'N/A'
            const comparison = averageAreaRatio != null && d.ratio != null
              ? (d.ratio >= averageAreaRatio ? '▲ At or above the average for areas with data' : '▼ Below the average for areas with data')
              : ''
            layer.bindTooltip(
              `<b>${lgaName}</b><br>` +
              `${escapeHtml(apiData.demand_measure || 'Demand')}: ${d.demand.toLocaleString()}<br>` +
              `Residential bed capacity: ${d.supply.toLocaleString()}<br>` +
              `Supply/Demand ratio: ${ratioLabel}<br>` +
              `${comparison}`,
              { sticky: true }
            )
          },
        })
        choroplethLayer.addTo(getMap())
        choroplethLayer.bringToBack()

      } else if (name === 'crime') {
        const apiData = await loadCrimeHeatmapData()
        if (!apiData.results.length) {
          overlayNotice.value = apiData.message || 'No crime statistics are available for this year.'
          return
        }
        const geojson = await loadLgaBoundaries()
        if (!getMap() || activeOverlay.value !== name) return
        renderCrimeOverlay(geojson, apiData)

      } else if (name === 'heatrisk') {
        const apiData = heatRiskCache ?? (heatRiskCache = await getHeatmapHeatRisk())
        if (!getMap() || activeOverlay.value !== name) return
        if (!apiData.results.length) {
          overlayNotice.value = apiData.message || 'Heat risk data is not available.'
          return
        }

        const scores = apiData.results
          .map(r => r.risk_score)
          .filter(s => s != null)
          .sort((a, b) => a - b)
        const pct = p => scores[Math.floor(p * scores.length)] ?? 0
        const [p20, p40, p60, p80] = [0.2, 0.4, 0.6, 0.8].map(pct)

        const getHrColor = score => {
          if (score == null) return '#adb5bd'
          if (score > p80) return '#9d0208'
          if (score > p60) return '#f3722c'
          if (score > p40) return '#f9c74f'
          if (score > p20) return '#52b788'
          return '#1e7145'
        }

        const markers = apiData.results.map(r =>
          L.circleMarker([r.lat, r.lon], {
            pane: 'heatRiskPane',
            radius: 8,
            fillColor: getHrColor(r.risk_score),
            fillOpacity: 0.9,
            color: 'rgba(0,0,0,0.25)',
            weight: 1,
          }).bindTooltip(
            `Heat Risk: ${escapeHtml(r.heat_risk)}<br>Score: ${r.risk_score?.toFixed(3) ?? 'N/A'}`,
            { sticky: true }
          )
        )
        heatRiskLayer = L.layerGroup(markers).addTo(getMap())

      } else if (name === 'environmental') {
        const apiData = bushfireCache ?? (bushfireCache = await getHeatmapBushfire())
        if (!apiData.results.length) {
          overlayNotice.value = apiData.message || 'Bushfire statistics are not available.'
          return
        }
        const geojson = await loadLgaBoundaries()
        if (!getMap() || activeOverlay.value !== name) return

        const countMap = Object.fromEntries(
          apiData.results.map(r => [normalizeLgaName(r.lga_name), r.bushfire_count])
        )
        const sorted = apiData.results.map(r => r.bushfire_count).sort((a, b) => a - b)
        const pct = p => sorted[Math.floor(p * sorted.length)] ?? 0
        const [p10, p25, p40, p55, p70, p85] = [0.10, 0.25, 0.40, 0.55, 0.70, 0.85].map(pct)

        choroplethLayer = L.geoJSON(geojson, {
          style(feature) {
            const key = normalizeLgaName(getFeatureLgaName(feature))
            const count = countMap[key]
            const fill =
              count == null ? '#e9ecef'
              : count > p85 ? '#9d0208'
              : count > p70 ? '#f94144'
              : count > p55 ? '#f3722c'
              : count > p40 ? '#f9c74f'
              : count > p25 ? '#a7c957'
              : count > p10 ? '#52b788'
              : '#1e7145'
            return { fillColor: fill, fillOpacity: 0.65, color: '#888', weight: 0.5 }
          },
          onEachFeature(feature, layer) {
            const key = normalizeLgaName(getFeatureLgaName(feature))
            const count = countMap[key]
            layer.bindTooltip(
              `<b>${escapeHtml(getFeatureLgaName(feature))}</b><br>Bushfires: ${count ?? 'No data'}`,
              { sticky: true }
            )
          },
        })
        choroplethLayer.addTo(getMap())
        choroplethLayer.bringToBack()
      }
    } catch {
      overlayNotice.value = 'Could not load this map overlay.'
    } finally {
      overlayLoading.value = false
    }
  }

  watch(selectedCrimeYear, async (year, previousYear) => {
    if (
      activeOverlay.value !== 'crime' ||
      overlayLoading.value ||
      year == null ||
      year === previousYear
    ) {
      return
    }

    overlayLoading.value = true
    overlayNotice.value = ''
    removeCurrentOverlay()

    try {
      const apiData = await loadCrimeHeatmapData(year)
      if (!apiData.results.length) {
        overlayNotice.value = apiData.message || 'No crime statistics are available for this year.'
        return
      }
      const geojson = await loadLgaBoundaries()
      if (getMap() && activeOverlay.value === 'crime' && selectedCrimeYear.value === year) {
        renderCrimeOverlay(geojson, apiData)
      }
    } catch {
      overlayNotice.value = 'Could not load this map overlay.'
    } finally {
      overlayLoading.value = false
    }
  })

  function resetOverlay() {
    activeOverlay.value = null
    removeCurrentOverlay()
  }

  return { activeOverlay, overlayLoading, overlayNotice, selectedCrimeYear, crimeYears, toggleOverlay, resetOverlay }
}
