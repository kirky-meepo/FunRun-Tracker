// Place search is limited to Cebu: a box around the province (Cebu island,
// Mactan, Bantayan, Camotes) in Geoapify's "rect:west,south,east,north" form.
// shortcut: a box is not a border, so the neighbouring provinces it also covers
// are removed by name; use a polygon filter if edge places still slip through.
export const CEBU_FILTER = 'rect:123.2,9.4,124.6,11.4';

const NEIGHBOUR_PROVINCES = /negros|bohol|siquijor|leyte|biliran/i;

// True for a Geoapify result that belongs to Cebu rather than a neighbouring province.
export function isCebuPlace(result) {
  return !NEIGHBOUR_PROVINCES.test(`${result.state || ''} ${result.county || ''} ${result.formatted || ''}`);
}
