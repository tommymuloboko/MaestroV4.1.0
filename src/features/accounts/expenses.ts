export type Expense={reference:string;description:string;category:string;amount:number;date:string};
export const expenseKey=(station:string)=>'maestro_station_expenses_'+station;
export function readExpenses(station:string):Expense[]{
  const entries=JSON.parse(localStorage.getItem(expenseKey(station))??'[]');
  if(!Array.isArray(entries))throw new Error('Invalid expense records');
  return entries;
}
