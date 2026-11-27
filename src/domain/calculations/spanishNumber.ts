/**
 * Parses numbers entered in Spanish/Bolivian locale (comma or dot decimal)
 * without converting unknown/empty values to zero.
 */
export function parseSpanishNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim().replace(/\s+/g, '');
  if (trimmed === '') return null;

  // Detect format:
  // If both ',' and '.' exist:
  //   - "1.234,56" -> dot is thousands, comma is decimal
  //   - "1,234.56" -> comma is thousands, dot is decimal
  let normalized = trimmed;
  const hasComma = normalized.includes(',');
  const hasDot = normalized.includes('.');

  if (hasComma && hasDot) {
    const lastComma = normalized.lastIndexOf(',');
    const lastDot = normalized.lastIndexOf('.');
    if (lastComma > lastDot) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Only comma: treat single comma as decimal separator; multiple commas as thousands
    const parts = normalized.split(',');
    if (parts.length === 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatSpanishNumber(
  value: number | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Pendiente';
  }
  const fixed = Number(value.toFixed(decimals));
  return fixed.toLocaleString('es-BO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}
