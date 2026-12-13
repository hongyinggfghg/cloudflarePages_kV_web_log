export const PUBLIC_HRT_CURVES = [
  { id: 'e2_total', label: '雌二醇（总量）', unit: 'pg/mL' },
  { id: 'e2_free', label: '雌二醇（游离）', unit: 'pg/mL' },
  { id: 'e2_bioavailable', label: '雌二醇（生物可利用）', unit: 'pg/mL' },
  { id: 't_total', label: '睾酮（总量）', unit: 'ng/dL' },
  { id: 't_free', label: '睾酮（游离）', unit: 'ng/dL' },
  { id: 't_bioavailable', label: '睾酮（生物可利用）', unit: 'ng/dL' },
  { id: 'cpa', label: '醋酸环丙孕酮（CPA）', unit: 'ng/mL' },
  { id: 'bicalutamide', label: '比卡鲁胺', unit: 'ng/mL' },
];

export const DEFAULT_PUBLIC_HRT_CURVES = ['e2_total', 't_total'];

export function sanitizePublicHrtCurveIds(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > PUBLIC_HRT_CURVES.length) return null;
  const allowed = new Set(PUBLIC_HRT_CURVES.map(curve => curve.id));
  const unique = new Set(value);
  if (unique.size !== value.length || value.some(id => typeof id !== 'string' || !allowed.has(id))) return null;
  return PUBLIC_HRT_CURVES.filter(curve => unique.has(curve.id)).map(curve => curve.id);
}
