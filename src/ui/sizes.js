// Order of size labels in the profile form. Labels are shown exactly as the catalog has them.
const LETTERS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL']

/** [group, number, label]: letters, then ages ("2-3Y", "7Y"), then numbers (EU), then other systems ("UK 9"). */
function rank(label) {
  const s = String(label)
  if (LETTERS.includes(s)) return [0, LETTERS.indexOf(s), s]
  const age = s.match(/^(\d{1,2})(?:-(\d{1,2}))?Y$/)
  if (age) return [1, Number(age[1]) + (age[2] ? Number(age[2]) / 100 : 0), s]
  if (/^\d+(\.\d+)?$/.test(s)) return [2, Number(s), s]
  const sys = s.match(/^([A-Z]+) (\d+(?:\.\d+)?)$/) // "UK 9", "US 10"
  if (sys) return [3, Number(sys[2]), sys[1]]
  return [4, 0, s]
}

export function compareSizes(a, b) {
  const [ga, na, sa] = rank(a)
  const [gb, nb, sb] = rank(b)
  return ga - gb || (ga === 3 && sa !== sb ? (sa < sb ? -1 : 1) : 0) || na - nb || (sa < sb ? -1 : sa > sb ? 1 : 0)
}
