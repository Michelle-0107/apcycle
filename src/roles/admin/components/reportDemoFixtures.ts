import type { ExportRecord } from './reportUtils'

/**
 * Retained as an empty array for runtime.ts export compatibility.
 * Environmental reports are computed synchronously from validated finalized records
 * rather than synthetic sample export rows.
 */
export const RPT_DEMO_EXPORTS: ExportRecord[] = []
