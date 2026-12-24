// The three tables. Their colours are in style.css, under [data-table]; test/couleurs.test.ts measures them.
export const TABLES = ['grenadine', 'vert', 'ancienne'] as const;
export type TableLook = (typeof TABLES)[number];
export const knownTable = (x: unknown): TableLook => (TABLES as readonly unknown[]).includes(x) ? (x as TableLook) : 'grenadine';
