/** Monthly alignment without forward-filling either source. */
export function sentimentHistory(snapshot, years = "ALL") {
  const values = (id) => new Map((snapshot?.series?.[id]?.observations ?? [])
    .filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.date))
    .map(p=>[p.date.slice(0,7),Number.isFinite(p.value)&&p.value>0?p.value:null]));
  const sentiment=values("UMCSENT"), spx=values("SHILLERSPX");
  const dates=[...new Set([...sentiment.keys(),...spx.keys()])].sort();
  if (!dates.length) return [];
  const n = m => Number(m.slice(0,4))*12+Number(m.slice(5,7))-1;
  const last=n(dates.at(-1)), first=n(dates[0]);
  const start=years==="ALL"?first:Math.max(first,last-Number(years)*12+1);
  const rows=[];
  for(let i=start;i<=last;i++){
    const date=`${Math.floor(i/12)}-${String(i%12+1).padStart(2,"0")}`;
    rows.push({date,sentiment:sentiment.get(date)??null,spx:spx.get(date)??null});
  }
  return rows;
}
