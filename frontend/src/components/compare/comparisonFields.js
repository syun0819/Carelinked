export const fieldInfo = {
  careType: 'The type of aged care service offered, such as residential care.',
  availability: 'Estimated availability for the care type shown. Confirm current vacancies directly with the provider.',
  overallRating: 'The overall star rating summarising quality, care, staffing and compliance signals.',
  residentExperienceRating: 'A rating based on resident experience feedback, including how residents feel about daily life and care.',
  staffingRating: 'A star rating that reflects staffing performance and care minute information.',
  complianceRating: 'A rating that reflects compliance history and whether regulatory concerns have been identified.',
  qualityMeasuresRating: 'A rating based on reported quality measures and care outcome indicators.',
  capacity: 'Published capacity for the service shown. Check current vacancies with the provider.',
  rnCareMinutes: 'Registered nurse care minutes delivered per resident per day compared with the target.',
  totalCareMinutes: 'Total direct care minutes delivered per resident per day compared with the target.',
  reFoodScore: 'Resident feedback score for food quality and meal experience.',
  reSafetyScore: 'Resident feedback score for feeling safe at the facility.',
  reRespectScore: 'Resident feedback score for being treated with respect.',
  reCaringScore: 'Resident feedback score for whether staff are caring and supportive.',
  reHomeScore: 'Survey score for how likely residents are to recommend the home.',
  governmentFunding: 'The amount of government funding reported for the facility.',
  provider: 'The organisation responsible for operating the facility.'
}

export const residentScoreRows = [
  { key: 'reFoodScore',    label: 'Resident - Food' },
  { key: 'reSafetyScore',  label: 'Resident - Safety' },
  { key: 'reRespectScore', label: 'Resident - Respect' },
  { key: 'reCaringScore',  label: 'Resident - Caring' },
  { key: 'reHomeScore',    label: 'Resident - Recommend This Home' },
]


export const qualityRatingRows = [
  { key: 'overallStarRating', label: 'Overall rating', help: 'overallRating' },
  { key: 'residentsExperienceRating', label: 'Resident experience rating', help: 'residentExperienceRating' },
  { key: 'staffingRating', label: 'Staffing rating', help: 'staffingRating' },
  { key: 'complianceRating', label: 'Compliance rating', help: 'complianceRating' },
  { key: 'qualityMeasuresRating', label: 'Quality measures rating', help: 'qualityMeasuresRating' },
]
