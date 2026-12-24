// The three tables. Each look gives them its own colours, under [data-table] in styles/<look>/variables.css; test/couleurs.test.ts measures them.
export const TABLES = ['grenadine', 'vert', 'ancienne'] as const;
export type TableLook = (typeof TABLES)[number];
export const knownTable = (x: unknown): TableLook => (TABLES as readonly unknown[]).includes(x) ? (x as TableLook) : 'grenadine';
