/** Calendar-aligned purchasing power, independent of display sampling. */
const positive = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
const levels = (snapshot, id) =>
  new Map((snapshot?.series?.[id]?.observations ?? []).map(({date,value}) =>
    [date.slice(0,7), positive(value) ? value : null]));
const month = (n) => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2,"0")}`;
const number = (m) => Number(m.slice(0,4))*12 + Number(m.slice(5,7))-1;
const quarterMean = (map, n) => {
  const values = [0,1,2].map(i => map.get(month(n+i)));
  return values.every(positive) ? values.reduce((a,b)=>a+b,0)/3 : null;
};
const ratio = (a,b) => positive(a) && positive(b) ? a/b : null;
const change = (a,b) => {
  const r = ratio(a,b);
  return r === null ? null : (r-1)*100;
};
export const earningsMeasures = [
  {key:"hourly", label:"Average hourly · CES", id:"CES0500000003", color:"#68c8d9"},
  {key:"weekly", label:"Average weekly · CES", id:"CES0500000011", color:"#71d6a1"},
  {key:"median", label:"Median weekly · CPS", id:"LES1252881500Q", color:"#e5bd72"},
  {key:"production", label:"Production / nonsupervisory hourly · CES", id:"AHETPI", color:"#ac9ee7"},
  {key:"eci", label:"Employment Cost Index · wages", id:"ECIWAG", color:"#e99da9"},
  {key:"official", label:"Official real weekly median · CPS", id:"LES1252881600Q", color:"#a8b5c5"},
];
export function realEarningsComparison(snapshot, {base="2020-01", deflator="CPIAUCSL"}={}) {
  if (!["CPIAUCSL","CPIAUCNS"].includes(deflator)) throw new Error("Unsupported CPI deflator");
  const cpi=levels(snapshot,deflator), hours=levels(snapshot,"AWHAETP");
  const maps=Object.fromEntries(earningsMeasures.map(m=>[m.key,levels(snapshot,m.id)]));
  const allMonths=[...cpi.keys(),...Object.values(maps).flatMap(m=>[...m.keys()])];
  if (!allMonths.length) return {rows:[], baseline:null, latest:null};
  const first=Math.min(...allMonths.map(number)), last=Math.max(...allMonths.map(number));
  const start=first-first%3, rows=[];
  for(let n=start;n<=last;n+=3){
    const date=month(n), price=quarterMean(cpi,n);
    const nominal={}, real={};
    for(const {key} of earningsMeasures){
      nominal[key]=["median","eci","official"].includes(key)?maps[key].get(date)??null:quarterMean(maps[key],n);
      real[key]=key==="official"?nominal[key]:ratio(nominal[key],price);
    }
    rows.push({date,price,nominal,real,hours:quarterMean(hours,n)});
  }
  const baseline=rows.find(r=>r.date===base)??null;
  for(let i=0;i<rows.length;i++){
    const r=rows[i]; r.index={};r.yoy={};r.qoq={};
    for(const {key} of earningsMeasures){
      const index=ratio(r.real[key],baseline?.real[key]);
      r.index[key]=index===null?null:100*index;
      r.yoy[key]=change(r.real[key],rows[i-4]?.real[key]);
      r.qoq[key]=change(r.real[key],rows[i-1]?.real[key]);
    }
    r.hoursYoy=change(r.hours,rows[i-4]?.hours);
    r.hoursQoq=change(r.hours,rows[i-1]?.hours);
  }
  const latest=rows.findLast(r=>positive(r.real.hourly)&&positive(r.real.median))??null;
  return {rows,baseline,latest};
}
