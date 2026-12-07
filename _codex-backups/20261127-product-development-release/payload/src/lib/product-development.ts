export const researchIdeasCategory = 'research_idea';
export const researchScheduleCategory = 'research_schedule';

export function isResearchIdeasRequest(params: URLSearchParams) {
  return params.get('workspace') === 'research-ideas';
}
