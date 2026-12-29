/**
 * Comparador semver liviano para rangos de versión
 */
export function parseSemver(vStr: string): [number, number, number] | null {
  const m = vStr.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  return [parseInt(m[1], 10), parseInt(m[2], 10), m[3] ? parseInt(m[3], 10) : 0];
}

export function compareSemver(a: [number, number, number], b: [number, number, number]): number {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] - b[1];
  return a[2] - b[2];
}

export function satisfiesVersion(actual: string, requirement?: string): boolean {
  if (!requirement || requirement.trim() === '*' || requirement.trim() === '') return true;

  const reqTrim = requirement.trim();
  const actualParts = parseSemver(actual);
  if (!actualParts) return false;

  const [aMaj, aMin, aPat] = actualParts;

  // Formato: >=1.2.3, >1.2.3, <=1.2.3, <1.2.3, =1.2.3, ^1.2.3, ~1.2.3 o 1.2.3
  const opMatch = reqTrim.match(/^([><=^~]=?|)\s*(.+)$/);
  if (!opMatch) return false;

  const op = opMatch[1] || '=';
  const reqParts = parseSemver(opMatch[2]);
  if (!reqParts) return false;

  const [rMaj, rMin, rPat] = reqParts;

  const diff = compareSemver([aMaj, aMin, aPat], [rMaj, rMin, rPat]);

  switch (op) {
    case '>=':
      return diff >= 0;
    case '>':
      return diff > 0;
    case '<=':
      return diff <= 0;
    case '<':
      return diff < 0;
    case '=':
    case '==':
      return diff === 0;
    case '^':
      // Mismo major y >= req
      return aMaj === rMaj && diff >= 0;
    case '~':
      // Mismo major y minor y >= req
      return aMaj === rMaj && aMin === rMin && diff >= 0;
    default:
      return diff === 0;
  }
}
