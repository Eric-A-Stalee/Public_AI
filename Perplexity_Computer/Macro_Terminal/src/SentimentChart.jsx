import React, { useMemo, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { sentimentHistory } from "./sentimentHistory.js";

const fmt = v => Number.isFinite(v) ? v.toLocaleString("en-US",{maximumFractionDigits:2}) : "N/A";
export default function SentimentChart({ snapshot, print = false }) {
  const [years,setYears]=useState("ALL");
  const rows=useMemo(()=>sentimentHistory(snapshot,years),[snapshot,years]);
  const prices=rows.map(r=>r.spx).filter(v=>v>0);
  const domain=prices.length?[Math.min(...prices)*0.9,Math.max(...prices)*1.1]:[10,10000];
  const ticks=[];
  for(let exp=Math.floor(Math.log10(domain[0]));exp<=Math.ceil(Math.log10(domain[1]));exp++)
    for(const factor of [1,2,5]){const v=factor*10**exp;if(v>=domain[0]&&v<=domain[1])ticks.push(v);}
  const sources=["UMCSENT","SHILLERSPX"];
  const retained=sources.some(id=>snapshot?.series?.[id]?.status==="error");
  return <article className="panel chart-panel" aria-label="Long-run consumer sentiment and S&P 500">
    <div className="panel-heading"><div><h3>Consumer sentiment &amp; S&amp;P 500</h3><p>Long-run monthly history · sentiment (linear left) · S&amp;P price (log right)</p></div><span className="unit-label">DUAL AXIS</span></div>
    {!print&&<div className="range-control" role="group" aria-label="Sentiment history range">
      {["10","20","40","ALL"].map(v=><button type="button" key={v} aria-pressed={years===v} className={years===v?"active":""} onClick={()=>setYears(v)}>{v==="ALL"?"ALL":v+"Y"}</button>)}
    </div>}
    <div className="chart-area" style={{height:print?180:380}}>
      {rows.length>0?<ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={print?{width:700,height:180}:undefined}>
        <LineChart data={rows} margin={{top:12,right:8,bottom:0,left:0}} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4"/>
          <XAxis dataKey="date" tickFormatter={v=>v.slice(0,4)} minTickGap={55} tick={{fill:"var(--muted)",fontSize:10}}/>
          <YAxis yAxisId="sentiment" domain={[0, "auto"]} width={43} tick={{fill:"#68c8d9",fontSize:10}}/>
          <YAxis yAxisId="spx" orientation="right" scale="log" domain={domain} ticks={ticks} allowDataOverflow width={62} tickFormatter={fmt} tick={{fill:"#e5bd72",fontSize:10}}/>
          <Tooltip labelFormatter={v=>v} formatter={(v,name)=>[fmt(v),name]}/>
          <Line yAxisId="sentiment" dataKey="sentiment" name="Michigan consumer sentiment" stroke="#68c8d9" strokeWidth={2} dot={({cx,cy,payload})=>payload?.date<"1978-01"&&Number.isFinite(cx)&&Number.isFinite(cy)?<circle key={payload.date} cx={cx} cy={cy} r={2} fill="#68c8d9"/>:null} connectNulls={false} isAnimationActive={false}/>
          <Line yAxisId="spx" dataKey="spx" name="S&P 500 price (monthly average)" stroke="#e5bd72" strokeWidth={2} dot={false} connectNulls={false} isAnimationActive={false}/>
        </LineChart>
      </ResponsiveContainer>:<p>Waiting for published observations.</p>}
    </div>
    <div className="chart-legend"><span><i style={{background:"#68c8d9"}}/>Sentiment · linear</span><span><i style={{background:"#e5bd72"}}/>S&amp;P 500 price · logarithmic</span></div>
    <div className="panel-foot"><span>{rows.length?`${rows[0].date} – ${rows.at(-1).date}`:"No history"}{retained?" · retained source data":""}{!prices.length?" · market history unavailable until refresh":""}</span><span><a className="source-link" href="https://fred.stlouisfed.org/series/UMCSENT" target="_blank" rel="noreferrer">UMCSENT ↗</a> <a className="source-link" href="https://datahub.io/core/s-and-p-500" target="_blank" rel="noreferrer">Shiller / DataHub ↗</a></span></div>
    <p className="cumulative-caption">Surveys of Consumers, University of Michigan, consumer sentiment © UMCSENT, retrieved from FRED. Before 1978 survey observations are irregular; gaps are not interpolated. S&amp;P nominal monthly average price, excluding dividends; predecessor index before March 1957. Source: Robert Shiller via DataHub Core (ODC-PDDL-1.0); latest provisional price omitted. Different release dates are preserved.</p>
  </article>;
}
