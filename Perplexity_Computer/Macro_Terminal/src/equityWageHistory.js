/** Nominal S&P price points per dollar of median weekly earnings.
 * A synthetic affordability ratio, not the price of an actual index fund.
 */
const positive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
const monthNumber = (date) => Number(date.slice(0,4))*12+Number(date.slice(5,7))-1;
const monthKey = (n) => `${Math.floor(n/12)}-${String(n%12+1).padStart(2,"0")}`;
const levels = (snapshot,id) => new Map((snapshot?.series?.[id]?.observations??[])
  .map(({date,value})=>[monthNumber(date),positive(value)?value:null]));

export function equityWageHistory(snapshot, years="ALL") {
  const prices=levels(snapshot,"SHILLERSPX");
  const wages=levels(snapshot,"LES1252881500Q");
  const quarters=[...wages.keys()].filter(n=>Number.isFinite(n)&&n%3===0).sort((a,b)=>a-b);
  if (!quarters.length) return {rows:[], latest:null, baseline:null};
  const rows=[];
  for(let n=quarters[0];n<=quarters.at(-1);n+=3){
    const months=[0,1,2].map(i=>prices.get(n+i));
    const spx=months.every(positive)?months.reduce((a,b)=>a+b,0)/3:null;
    const wage=wages.get(n)??null;
    const ratio=positive(spx)&&positive(wage)?spx/wage:null;
    rows.push({date:monthKey(n),spx,wage,ratio});
  }
  const baseline=rows.find(r=>positive(r.ratio))??null;
  const latest=rows.findLast(r=>positive(r.ratio))??null;
  for(let i=0;i<rows.length;i++){
    const r=rows[i], prior=rows[i-4];
    r.yoy=positive(r.ratio)&&positive(prior?.ratio)?(r.ratio/prior.ratio-1)*100:null;
    r.index=positive(r.ratio)&&baseline?100*r.ratio/baseline.ratio:null;
  }
  const end=latest?monthNumber(latest.date):quarters.at(-1);
  return {rows:years==="ALL"?rows:rows.filter(r=>monthNumber(r.date)>end-Number(years)*12), latest, baseline};
}
