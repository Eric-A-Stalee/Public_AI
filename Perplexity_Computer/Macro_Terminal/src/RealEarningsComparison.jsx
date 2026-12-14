import React, { useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import { earningsMeasures, realEarningsComparison } from "./realEarnings.js";

const quarter = (date) => date ? `Q${Math.floor((Number(date.slice(5,7))-1)/3)+1} ${date.slice(0,4)}` : "Unavailable";
const fmt = (v, suffix="%", signed=true) => Number.isFinite(v) ? `${signed&&v>0?"+":""}${v.toFixed(2)}${suffix}` : "N/A";
export default function RealEarningsComparison({snapshot, print=false}) {
  const [deflator,setDeflator]=useState("CPIAUCSL");
  const [base,setBase]=useState("2020-01");
  const [scale,setScale]=useState("index");
  const [extra,setExtra]=useState(false);
  const model=useMemo(()=>realEarningsComparison(snapshot,{base,deflator}),[snapshot,base,deflator]);
  const {rows, latest, baseline}=model;
  const measures=extra ? earningsMeasures : earningsMeasures.slice(0,3);
  const choices=rows.filter(r=>r.real.hourly!==null&&r.real.median!==null);
  const chartRows=rows.filter(r=>r.date>=base).map(r=>({date:r.date,...Object.fromEntries(measures.map(m=>[m.key,r.index[m.key]===null?null:r.index[m.key]-(scale==="change"?100:0)]))}));
  const last=rows.at(-1);
  return (
    <article className="panel cumulative-panel" aria-label="Matched-quarter real earnings">
      <div className="panel-heading">
        <div><div className="eyebrow">LABOR / PURCHASING POWER</div><h3>Real earnings across worker populations</h3><p>Matched calendar quarters · average hourly, average weekly and median weekly pay</p></div>
      </div>
      {!print&&<div className="cumulative-controls">
        <label className="cumulative-start">Baseline<select value={base} onChange={e=>setBase(e.target.value)}>
          {!choices.some(r=>r.date===base)&&<option value={base}>{quarter(base)} (unavailable)</option>}
          {choices.map(r=><option key={r.date} value={r.date}>{quarter(r.date)}</option>)}
        </select></label>
        <label className="cumulative-start">CPI deflator<select value={deflator} onChange={e=>setDeflator(e.target.value)}><option value="CPIAUCSL">Seasonally adjusted</option><option value="CPIAUCNS">Not seasonally adjusted</option></select></label>
        <label className="cumulative-start">Scale<select value={scale} onChange={e=>setScale(e.target.value)}><option value="index">Index (100)</option><option value="change">Cumulative %</option></select></label>
        <label><input type="checkbox" checked={extra} onChange={e=>setExtra(e.target.checked)}/> Additional wage benchmarks</label>
      </div>}
      <p className="cumulative-period">Baseline: <strong>{quarter(base)}</strong> · latest matched hourly / median quarter: <strong>{quarter(latest?.date)}</strong> · CPI: {deflator==="CPIAUCSL"?"SA":"NSA"}</p>
      {(!baseline||baseline.real.hourly===null||baseline.real.median===null)&&<p className="cumulative-source-warning">Selected baseline is unavailable in this snapshot. Choose a valid quarter; no automatic rebasing.</p>}
      <div className="chart-area cumulative-main-area" role="group" aria-label="Quarterly purchasing power comparison">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={print?{width:700,height:160}:undefined}>
          <LineChart data={chartRows} margin={{top:12,right:14,bottom:10,left:0}}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false}/>
            <XAxis dataKey="date" tickFormatter={quarter} minTickGap={45} tick={{fontSize:10,fill:"currentColor"}}/>
            <YAxis domain={["auto","auto"]} tickFormatter={v=>fmt(v,scale==="change"?"%":"",false)} tick={{fontSize:10,fill:"currentColor"}}/>
            <Tooltip labelFormatter={quarter} formatter={(v,name)=>[fmt(v,scale==="change"?"%":"",scale==="change"),name]}/>
            <ReferenceLine y={scale==="change"?0:100} stroke="var(--muted)" strokeDasharray="4 4"/>
            {measures.map(m=><Line key={m.key} dataKey={m.key} name={m.label} stroke={m.color} strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false}/>)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div style={{overflowX:"auto"}}>
        <table className="cumulative-method" style={{width:"100%",textAlign:"right",fontVariantNumeric:"tabular-nums"}}>
          <caption style={{textAlign:"left"}}>All changes at the same matched quarter ({quarter(latest?.date)})</caption>
          <thead><tr><th scope="col" style={{textAlign:"left"}}>Measure</th><th scope="col">Real YoY</th><th scope="col">Real QoQ</th><th scope="col">Since baseline</th></tr></thead>
          <tbody>{measures.map(m=><tr key={m.key}><th scope="row" style={{textAlign:"left",color:m.color}}>{m.label}</th><td>{fmt(latest?.yoy[m.key])}</td><td>{fmt(latest?.qoq[m.key])}</td><td>{fmt(latest?.index[m.key]==null?null:latest.index[m.key]-100)}</td></tr>)}
          <tr><th scope="row" style={{textAlign:"left"}}>Average weekly paid hours (nominal)</th><td>{fmt(latest?.hoursYoy)}</td><td>{fmt(latest?.hoursQoq)}</td><td>{fmt(latest?.hours&&baseline?.hours?(latest.hours/baseline.hours-1)*100:null)}</td></tr></tbody>
        </table>
      </div>
      <p className="cumulative-caption">Monthly series are averaged over three complete months. CPS median and ECI are native quarters. Missing observations break lines and block exact-lag comparisons. Later incomplete quarters ({quarter(last?.date)}) do not replace the matched endpoint. Official real median is already deflated and is not affected by the CPI selector.</p>
      <p className="cumulative-caveat">CES covers private payroll jobs, including part-time employees; CPS covers full-time wage and salary workers including government. Mean and median are not interchangeable. ECI controls occupational and industry composition; hours are paid hours, not the hours of the median worker. NSA CPI can introduce seasonal effects into QoQ comparisons.</p>
      <div className="cumulative-sources">{[...measures.map(m=>[m.id,m.label]),["AWHAETP","Weekly paid hours"],[deflator,"CPI"]].map(([id,label])=><div key={id}><a className="source-link" href={`https://fred.stlouisfed.org/series/${id}`} target="_blank" rel="noreferrer">{label} · FRED/BLS</a></div>)}</div>
    </article>
  );
}
