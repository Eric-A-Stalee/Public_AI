import test from "node:test";
import assert from "node:assert/strict";
import { equityWageHistory } from "../src/equityWageHistory.js";
const series=values=>({observations:Object.entries(values).map(([date,value])=>({date:date+"-01",value}))});
const snapshot={series:{
 SHILLERSPX:series({"1979-01":90,"1979-02":100,"1979-03":110,"1979-04":120,"1979-05":null,"1979-06":130,"1979-07":140,"1979-08":150,"1979-09":160,"1980-01":180,"1980-02":200,"1980-03":220,"1980-04":220,"1980-05":230}),
 LES1252881500Q:series({"1979-01":200,"1979-04":210,"1979-07":null,"1980-01":250,"1980-04":260})
}};
test("uses all three months and matching wages, leaving absent quarters blank",()=>{
 const {rows,latest,baseline}=equityWageHistory(snapshot);
 assert.equal(rows.length,6);
 assert.equal(baseline.ratio,0.5);
 assert.equal(rows[1].ratio,null);
 assert.equal(rows[2].ratio,null);
 assert.equal(rows[3].ratio,null);
 assert.equal(rows[5].ratio,null);
 assert.equal(latest.date,"1980-01");
 assert.equal(latest.ratio,0.8);
 assert.equal(latest.index,160);
 assert.ok(Math.abs(latest.yoy-60)<1e-10);
});
test("no fabricated denominator or partial market quarter",()=>{
 assert.equal(equityWageHistory({series:{SHILLERSPX:snapshot.series.SHILLERSPX}}).latest,null);
 assert.equal(equityWageHistory({series:{LES1252881500Q:snapshot.series.LES1252881500Q}}).latest,null);
});
test("range changes do not rebase or change the latest matched quarter",()=>{
 const s={series:{SHILLERSPX:series({"1979-01":90,"1979-02":100,"1979-03":110,"2026-07":7000,"2026-08":7100,"2026-09":7200}),LES1252881500Q:series({"1979-01":200,"2026-07":1200})}};
 const full=equityWageHistory(s),recent=equityWageHistory(s,"10");
 assert.ok(recent.rows.length<full.rows.length);
 assert.deepEqual(recent.baseline,full.baseline);
 assert.deepEqual(recent.latest,full.latest);
});
