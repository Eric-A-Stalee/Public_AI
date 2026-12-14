import test from "node:test";
import assert from "node:assert/strict";
import { parseShillerCsv, collectSnapshot, fetchFredSeries } from "../scripts/data-lib.mjs";
import { sentimentHistory } from "../src/sentimentHistory.js";

const csv="Date,SP500,Dividend\n1952-11-01,24.5,1\n1952-12-01,,1\n1953-01-01,25,1\n1953-02-01,26,1\n";
test("Shiller parser preserves missing prices and drops provisional latest month",()=>{
  assert.deepEqual(parseShillerCsv(csv,{startDate:"1952-11-01",endDate:"2026-12-14"}),[
    {date:"1952-11-01",value:24.5},{date:"1952-12-01",value:null},{date:"1953-01-01",value:25}
  ]);
  assert.throws(()=>parseShillerCsv(csv.replace("24.5","0")),/price/);
  assert.throws(()=>parseShillerCsv("Date,Wrong\n1952-11-01,1"),/header/);
});
test("Shiller request never sends FRED credentials",async()=>{
  let url;
  await fetchFredSeries("SHILLERSPX",{provider:"shiller",apiKey:"secret-test-key",startDate:"1952-11-01",endDate:"2026-12-14",retries:0,
    fetchImpl:async input=>{url=input.toString();return new Response(csv,{headers:{"content-type":"text/plain"}});}
  });
  assert.equal(new URL(url).hostname,"raw.githubusercontent.com");
  assert.ok(!url.includes("secret-test-key"));
});
test("per-series history overrides do not change ordinary seven-year requests",async()=>{
  const meta=id=>({id,label:id,unit:"index",frequency:"monthly",staleAfterDays:100,source:"Test",sourceUrl:"https://example.com",enabled:true});
  const requests={};
  const result=await collectSnapshot({UMCSENT:{...meta("UMCSENT"),startDate:"1952-11-01"},SHILLERSPX:{...meta("SHILLERSPX"),provider:"shiller",startDate:"1952-11-01"},CPIAUCSL:meta("CPIAUCSL")},null,{
    now:()=>new Date("2026-12-14T00:00:00Z"),requestSpacingMs:0,fetchSeries:async(id,options)=>{requests[id]=options;return [{date:options.startDate,value:1}];}
  });
  assert.equal(requests.UMCSENT.startDate,"1952-11-01");
  assert.equal(requests.CPIAUCSL.startDate,"2019-12-01");
  assert.equal(requests.SHILLERSPX.provider,"shiller");
  assert.equal(result.series.SHILLERSPX.status,"ok");
});
test("monthly calendar preserves absent observations and excludes nonpositive prices",()=>{
  const snapshot={series:{UMCSENT:{observations:[{date:"1952-11-01",value:86.2},{date:"1953-01-01",value:90}]},SHILLERSPX:{observations:[{date:"1952-12-01",value:25},{date:"1953-01-01",value:0}]}}};
  assert.deepEqual(sentimentHistory(snapshot),[{date:"1952-11",sentiment:86.2,spx:null},{date:"1952-12",sentiment:null,spx:25},{date:"1953-01",sentiment:90,spx:null}]);
});
