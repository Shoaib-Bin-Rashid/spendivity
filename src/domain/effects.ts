import type {Transaction} from './types';

// Existing rows encode direction in type. Reserved categories distinguish
// principal and balance corrections without rewriting historic SQLite tables.
export const specialCategories = [
  'Principal · Borrow','Principal · Lend','Principal · Repay','Principal · Recover',
  'Balance adjustment · Increase','Balance adjustment · Decrease'
] as const;
export function isCashMovement(row:Pick<Transaction,'type'|'category'>){
  return row.type!=='transfer' && specialCategories.some(c=>c===row.category);
}
export function isReserved(category:string){
  return category==='Opening Balance'||specialCategories.some(c=>c===category);
}
