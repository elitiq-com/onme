// The feed normalizer uses bare numbers for EU and prefixes for UK/US.
// Keep the exact catalog label in every group, including waist/length labels.
export function sizeSystem(label) {
  if (/^\d{1,2}(-\d{1,2})?Y$/.test(label)) return 'age'
  if (/^\d+(\.\d+)?$/.test(label)) return 'EU'
  if (/^(UK|US) /.test(label)) return label.split(' ')[0]
  if (/^W\d/.test(label)) return 'W/L'
  return 'letters'
}

// Older profiles stored a single label per category.
export function savedLabels(value) {
  return (typeof value === 'string' ? [value] : Object.values(value || {})).filter(Boolean)
}
