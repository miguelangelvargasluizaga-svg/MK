import type { ProjectCounters } from './types';

export type CodePrefix =
  | 'INF'
  | 'V'
  | 'U'
  | 'ENT'
  | 'N'
  | 'H'
  | 'FOT'
  | 'MED'
  | 'CR'
  | 'R'
  | 'PEND'
  | 'M';

export function formatCode(prefix: CodePrefix, sequence: number): string {
  if (prefix === 'M') {
    return `M${String(sequence).padStart(2, '0')}`;
  }
  return `${prefix}-${String(sequence).padStart(3, '0')}`;
}

export function formatFormBaseCode(formId: string, sequence: number): string {
  const compact = formId.replace('-', '');
  return `${compact}-${String(sequence).padStart(3, '0')}`;
}

export function formatModulePresentationCode(
  confirmedModuleCode: string | null | undefined,
  baseCode: string
): string {
  if (!confirmedModuleCode) return baseCode;
  return `${confirmedModuleCode}-${baseCode}`;
}

export function createInitialCounters(): ProjectCounters {
  return {
    visit: 0,
    unit: 0,
    interview: 0,
    need: 0,
    finding: 0,
    photograph: 0,
    measurement: 0,
    sketch: 0,
    risk: 0,
    pending: 0,
    confirmedModule: 0,
    formSeq: {},
  };
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nextProjectCode(existingCodes: string[]): string {
  let max = 0;
  for (const code of existingCodes) {
    const match = /^INF-(\d+)$/.exec(code);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (n > max) max = n;
    }
  }
  return formatCode('INF', max + 1);
}
