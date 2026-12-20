export function productColor(fuel:string){
  if(/diesel|gasoil/i.test(fuel))return '#9800cc';
  if(/unleaded|petrol|gasoline/i.test(fuel))return '#00ae1b';
  return '#2676db';
}
