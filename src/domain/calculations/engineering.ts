export interface CalculationResult {
  value: number | null;
  unit: string;
  formulaText: string;
  disclaimer: string;
}

const PRELIMINARY_DISCLAIMER =
  'Cálculo técnico preliminar de relevamiento. No constituye cómputo métrico definitivo ni dimensionamiento o certificación estructural.';

export function calculateRectangularArea(
  length: number | null,
  width: number | null,
  unit = 'm'
): CalculationResult {
  if (length === null || width === null || length < 0 || width < 0) {
    return {
      value: null,
      unit: `${unit}²`,
      formulaText: 'Área rectangular = largo × ancho',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number((length * width).toFixed(4)),
    unit: `${unit}²`,
    formulaText: `Área rectangular = ${length} ${unit} × ${width} ${unit}`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculateTriangularArea(
  base: number | null,
  height: number | null,
  unit = 'm'
): CalculationResult {
  if (base === null || height === null || base < 0 || height < 0) {
    return {
      value: null,
      unit: `${unit}²`,
      formulaText: 'Área triangular = (base × altura) / 2',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number(((base * height) / 2).toFixed(4)),
    unit: `${unit}²`,
    formulaText: `Área triangular = (${base} ${unit} × ${height} ${unit}) / 2`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculateCircularArea(
  radius: number | null,
  unit = 'm'
): CalculationResult {
  if (radius === null || radius < 0) {
    return {
      value: null,
      unit: `${unit}²`,
      formulaText: 'Área circular = π × radio²',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number((Math.PI * radius * radius).toFixed(4)),
    unit: `${unit}²`,
    formulaText: `Área circular = π × (${radius} ${unit})²`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculateRectangularPerimeter(
  length: number | null,
  width: number | null,
  unit = 'm'
): CalculationResult {
  if (length === null || width === null || length < 0 || width < 0) {
    return {
      value: null,
      unit,
      formulaText: 'Perímetro = 2 × (largo + ancho)',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number((2 * (length + width)).toFixed(4)),
    unit,
    formulaText: `Perímetro = 2 × (${length} ${unit} + ${width} ${unit})`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculatePrismaticVolume(
  length: number | null,
  width: number | null,
  height: number | null,
  unit = 'm'
): CalculationResult {
  if (
    length === null ||
    width === null ||
    height === null ||
    length < 0 ||
    width < 0 ||
    height < 0
  ) {
    return {
      value: null,
      unit: `${unit}³`,
      formulaText: 'Volumen prismático = largo × ancho × altura',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number((length * width * height).toFixed(4)),
    unit: `${unit}³`,
    formulaText: `Volumen prismático = ${length} ${unit} × ${width} ${unit} × ${height} ${unit}`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculateCylindricalVolume(
  radius: number | null,
  height: number | null,
  unit = 'm'
): CalculationResult {
  if (radius === null || height === null || radius < 0 || height < 0) {
    return {
      value: null,
      unit: `${unit}³`,
      formulaText: 'Volumen cilíndrico = π × radio² × altura',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number((Math.PI * radius * radius * height).toFixed(4)),
    unit: `${unit}³`,
    formulaText: `Volumen cilíndrico = π × (${radius} ${unit})² × ${height} ${unit}`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export function calculateSlopePercent(
  verticalDrop: number | null,
  horizontalDistance: number | null
): CalculationResult {
  if (
    verticalDrop === null ||
    horizontalDistance === null ||
    horizontalDistance <= 0
  ) {
    return {
      value: null,
      unit: '%',
      formulaText: 'Pendiente (%) = (desnivel / distancia horizontal) × 100',
      disclaimer: PRELIMINARY_DISCLAIMER,
    };
  }
  return {
    value: Number(((verticalDrop / horizontalDistance) * 100).toFixed(2)),
    unit: '%',
    formulaText: `Pendiente (%) = (${verticalDrop} / ${horizontalDistance}) × 100`,
    disclaimer: PRELIMINARY_DISCLAIMER,
  };
}

export type LengthUnit = 'mm' | 'cm' | 'm';
export type AreaUnit = 'cm²' | 'm²' | 'ha';
export type VolumeUnit = 'l' | 'm³';

export function convertUnit(
  value: number | null,
  from: string,
  to: string
): number | null {
  if (value === null) return null;
  const factorsToBase: Record<string, { group: string; factor: number }> = {
    mm: { group: 'length', factor: 0.001 },
    cm: { group: 'length', factor: 0.01 },
    m: { group: 'length', factor: 1 },
    'cm²': { group: 'area', factor: 0.0001 },
    'm²': { group: 'area', factor: 1 },
    ha: { group: 'area', factor: 10000 },
    l: { group: 'volume', factor: 0.001 },
    'm³': { group: 'volume', factor: 1 },
  };

  const f = factorsToBase[from];
  const t = factorsToBase[to];
  if (!f || !t || f.group !== t.group) return null;
  return Number(((value * f.factor) / t.factor).toFixed(6));
}
