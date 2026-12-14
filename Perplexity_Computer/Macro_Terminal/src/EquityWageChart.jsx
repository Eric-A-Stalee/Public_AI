import React, { useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import { equityWageHistory } from "./equityWageHistory.js";
const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d}):"N/A";
const quarter=date=>date?`Q${Math.floor((Number(date.slice(5,7))-1)/3)+1} ${date.slice(0,4)}`:"Unavailable";

export default function EquityWageChart({snapshot,print=false}){
  const [years,setYears]=useState("ALL");
  const [mode,setMode]=useState("ratio");
  const [log,setLog]=useState(false);
  const {rows,latest,baseline}=useMemo(()=>equityWageHistory(snapshot,years),[snapshot,years]);
  const values=rows.map(r=>r[mode]).filter(v=>v>0);
  const domain=log&&values.length?[Math.min(...values)*0.9,Math.max(...values)*1.1]:[0,"auto"];
  const retained=["SHILLERSPX","LES1252881500Q"].some(id=>snapshot?.series?.[id]?.status==="error");
  return <article className="panel cumulative-panel" aria-label="S&P 500 relative to median weekly earnings">
    <div className="panel-heading"><div><div className="eyebrow">CAPITAL / LABOR</div><h3>S&amp;P 500 relative to median weekly earnings</h3><p>How many gross median weekly paychecks equal the numerical level of the S&amp;P 500?</p></div><span className="unit-label">{mode==="ratio"?"WEEKS EQUIVALENT":"BASE = 100"}</span></div>
    {!print&&<div className="cumulative-controls">
      <div className="range-control" role="group" aria-label="Equity wage history range">{["10","20","40","ALL"].map(v=><button type="button" key={v} aria-pressed={years===v} className={years===v?"active":""} onClick={()=>setYears(v)}>{v==="ALL"?"ALL":v+"Y"}</button>)}</div>
      <label className="cumulative-start">Measure<select value={mode} onChange={e=>setMode(e.target.value)}><option value="ratio">Weeks of median pay</option><option value="index">First matched quarter = 100</option></select></label>
      <label><input type="checkbox" checked={log} onChange={e=>setLog(e.target.checked)}/> Logarithmic scale</label>
    </div>}
    <dl className="cumulative-totals">
      <div><dt>Latest matched quarter</dt><dd>{fmt(latest?.ratio)}×</dd><small>{quarter(latest?.date)}</small></div>
      <div><dt>First matched quarter</dt><dd>{fmt(baseline?.ratio)}×</dd><small>{quarter(baseline?.date)}</small></div>
      <div><dt>Relative to first quarter</dt><dd>{fmt(latest&&baseline?latest.ratio/baseline.ratio:null)}×</dd><small>Increase in equity price per weekly dollar</small></div>
      <div><dt>Year-over-year change</dt><dd>{latest?.yoy==null?"N/A":`${latest.yoy>0?"+":""}${fmt(latest.yoy)}%`}</dd><small>Exact same calendar quarter</small></div>
    </dl>
    <div className="chart-area" style={{height:print?180:340}} role="group" aria-label="Historical S&P price to median weekly earnings ratio">
      {values.length?<ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={print?{width:700,height:180}:undefined}>
        <LineChart data={rows} margin={{top:12,right:16,bottom:0,left:0}} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4"/>
          <XAxis dataKey="date" tickFormatter={v=>v.slice(0,4)} minTickGap={45} tick={{fill:"var(--muted)",fontSize:10}}/>
          <YAxis scale={log?"log":"linear"} domain={domain} allowDataOverflow={log} width={55} tickFormatter={v=>fmt(v,mode==="ratio"?1:0)} tick={{fill:"var(--muted)",fontSize:10}}/>
          <Tooltip content={({active,payload})=>{const r=payload?.[0]?.payload;return active&&r?<div className="chart-tooltip"><strong>{quarter(r.date)}</strong><div><span>S&amp;P quarterly average</span><b>{fmt(r.spx)}</b></div><div><span>Median weekly pay</span><b>${fmt(r.wage,0)}</b></div><div><span>Weeks equivalent</span><b>{fmt(r.ratio)}</b></div><div><span>Rebased index</span><b>{fmt(r.index)}</b></div></div>:null;}}/>
          {mode==="index"&&<ReferenceLine y={100} stroke="var(--muted)" strokeDasharray="4 4"/>}
          <Line dataKey={mode} name="Equity price / median weekly pay" stroke="#e5bd72" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false}/>
        </LineChart>
      </ResponsiveContainer>:<p>Waiting for complete matched quarterly observations.</p>}
    </div>
    <p className="cumulative-caption">Quarterly arithmetic average of all three monthly nominal S&amp;P prices divided by the same quarter's nominal full-time median weekly earnings. No CPI adjustment is needed: the shared price deflator cancels. The full historical baseline is retained across range changes. {retained?"One or more sources retain previously fetched data. ":""}Missing months or wages produce gaps; partial quarters are excluded from the latest reading.</p>
    <p className="cumulative-caveat">This is a synthetic price-to-pay ratio, not the cost of a tradable share, a valuation multiple or an estimate of actual savings. It excludes dividends, taxes, household expenses and employer benefits. A rising ratio means equity prices have grown faster than gross median weekly pay.</p>
    <div className="panel-foot"><span>Historical wage coverage begins Q1 1979, subject to refresh.</span><span><a className="source-link" href="https://fred.stlouisfed.org/series/LES1252881500Q" target="_blank" rel="noreferrer">BLS / FRED ↗</a> <a className="source-link" href="https://datahub.io/core/s-and-p-500" target="_blank" rel="noreferrer">Shiller / DataHub ↗</a></span></div>
  </article>;
}
