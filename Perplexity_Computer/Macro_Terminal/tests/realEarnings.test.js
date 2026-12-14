import test from "node:test";
import assert from "node:assert/strict";
import { realEarningsComparison } from "../src/realEarnings.js";
const series = (values) => ({observations:Object.entries(values).map(([date,value])=>({date:date+"-01",value}))});
const close = (actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const snapshot={series:{
  CPIAUCSL:series({"2020-01":100,"2020-02":100,"2020-03":100,"2020-04":110,"2020-05":null,"2020-06":110,"2020-07":120,"2020-08":120,"2020-09":120,"2020-10":130,"2020-11":130}),
  CPIAUCNS:series({"2020-01":100,"2020-02":100,"2020-03":100,"2020-07":125,"2020-08":125,"2020-09":125}),
  CES0500000003:series({"2020-01":10,"2020-02":10,"2020-03":10,"2020-04":11,"2020-05":11,"2020-06":11,"2020-07":13,"2020-08":13,"2020-09":13,"2020-10":14,"2020-11":14}),
  CES0500000011:series({"2020-01":300,"2020-02":400,"2020-03":500,"2020-07":520,"2020-08":520,"2020-09":520}),
  LES1252881500Q:series({"2020-01":400,"2020-04":null,"2020-07":480}),
  LES1252881600Q:series({"2020-01":100,"2020-07":102}),
  AWHAETP:series({"2020-01":30,"2020-02":40,"2020-03":50,"2020-07":40,"2020-08":40,"2020-09":40}),
}};
test("matched quarters preserve gaps, recover baseline ratios, and reject partial quarters",()=>{
  const {rows,latest}=realEarningsComparison(snapshot);
  assert.equal(latest.date,"2020-07");
  assert.equal(rows[1].index.hourly,null);
  assert.equal(rows[1].index.median,null);
  assert.equal(rows[2].qoq.hourly,null);
  assert.equal(rows[2].qoq.median,null);
  close(rows[2].index.hourly,100*1.3/1.2);
  close(rows[2].index.weekly,100*1.3/1.2);
  close(rows[2].index.median,100);
  assert.equal(rows[3].index.hourly,null);
  assert.equal(rows[3].nominal.hourly,null);
  close(rows[2].hours,40);
});
test("official real median is not deflated twice and CPI selector changes custom ratios",()=>{
  const sa=realEarningsComparison(snapshot).latest;
  const nsa=realEarningsComparison(snapshot,{deflator:"CPIAUCNS"}).latest;
  close(sa.index.official,102);
  close(nsa.index.official,102);
  close(nsa.index.median,96);
});
test("missing baseline never silently rebases and absent extra series remain null",()=>{
  const {latest}=realEarningsComparison(snapshot,{base:"2019-01"});
  assert.equal(latest.index.hourly,null);
  assert.equal(latest.index.eci,null);
  assert.equal(realEarningsComparison(null).latest,null);
});
test("exact four-quarter lag and no skipping a missing month in quarterly averages",()=>{
  const s={series:{CPIAUCSL:series({"2020-01":100,"2020-02":100,"2020-03":100,"2021-01":110,"2021-02":110,"2021-03":110}),CES0500000003:series({"2020-01":10,"2020-02":10,"2020-03":10,"2021-01":11,"2021-02":11,"2021-03":11}),LES1252881500Q:series({"2020-01":400,"2021-01":420})}};
  const {latest,rows}=realEarningsComparison(s);
  assert.equal(rows.length,5);
  close(latest.yoy.hourly,0);
  close(latest.yoy.median,(420/400/1.1-1)*100);
  assert.equal(latest.qoq.hourly,null);
});
