export async function estimateWaitTime(request) {
  const input = await request.json().catch(() => null)
  const body = input && typeof input === 'object' ? input : {}
  const urgency = String(body.urgency || body.priority || '').toLowerCase()
  const hasHighNeed = Object.values(body).some(value => String(value).toLowerCase().includes('high'))
  let days = 41
  if (urgency.includes('urgent') || hasHighNeed) days = 24
  if (String(body.location || '').toLowerCase().includes('regional')) days += 14
  const outcome = days <= 30 ? 'less_than_median' : days <= 60 ? 'around_median' : 'more_than_median'
  const category = days <= 30 ? 'Shorter than average' : days <= 60 ? 'Around average' : 'Longer than average'
  return {
    outcome,
    estimated_days: days,
    estimate_days: days,
    wait_days: days,
    category,
    outcome_label: category,
    message: `Estimated wait time: ${days} days`,
    explanation: 'Demo estimate based on AIHW median wait-time context and portfolio-site inputs.'
  }
}
