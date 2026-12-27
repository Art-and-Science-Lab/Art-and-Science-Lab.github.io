"use strict";
const {ages,settings,configurePopulation,Sampler,fit}=Model;
const $=id=>document.getElementById(id),fmt=x=>Number(x).toLocaleString("en-US"),pct=x=>x==null?"—":(x*100).toFixed(1)+"%",ciText=ci=>ci?pct(ci[0])+"–"+pct(ci[1]):"—";
const sampler=new Sampler(42);
let currentN=1000,seed=42,draws=1,rows=[],regression=null,unweighted=null,pending=0;
const colors={grid:"#dce5e8",teal:"#087e83",orange:"#d85b31",truth:"#40494e",blue:"#367abd",bar:"#8baab6"};
const right=860,left=68;
const step=()=> (right-left)/(settings.maxAge-settings.minAge);
const X=a=>left+(a-settings.minAge)*step();
const tickAge=a=>a===settings.minAge||a===settings.maxAge||(a-settings.minAge)%Math.max(1,Math.ceil((ages.length-1)/20))===0;
const barWidth=()=>Math.min(26,step()*.66);
const svgText=(x,y,s,props="")=>'<text x="'+x+'" y="'+y+'" '+props+'>'+s+'</text>';
const line=(x1,y1,x2,y2,props="")=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+props+'/>';
const axisText='fill="#657781" font-size="13"',titleText='fill="#536874" font-size="13" font-weight="600"';
function chartPath(fn,Y){return Array.from({length:401},(_,i)=>{let a=settings.minAge+(settings.maxAge-settings.minAge)*i/400;return (i?"L":"M")+X(a).toFixed(2)+" "+Y(fn(a)).toFixed(2);}).join(" ");}
function ageHits(top,bottom){return rows.map(r=>{const a=r.age, w=Math.min(39.6,step()),tip=a+' yr · N='+fmt(r.n)+' · Live births='+fmt(r.births)+' · Observed '+pct(r.p)+' · Reference '+pct(r.truth)+' · Wilson 95% CI '+ciText(r.ci);return '<rect class="age-hit" x="'+(X(a)-w/2)+'" y="'+top+'" width="'+w+'" height="'+(bottom-top)+'" fill="transparent" tabindex="0" aria-label="'+tip+'"><title>'+tip+'</title></rect>';}).join("");}
function renderOutcome(){
 const el=$("outcome-chart"),top=24,bottom=240,Y=p=>bottom-p*(bottom-top);
 const maxN=Math.max(1,...rows.map(r=>r.n)),maxRad=Math.min(9,step()*.35);
 let m='<defs><clipPath id="plot-clip"><rect x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'"/></clipPath></defs>';
 for(let i=0;i<=5;i++){const p=i/5;m+=line(left,Y(p),right,Y(p),'stroke="'+colors.grid+'" stroke-width="1"')+svgText(left-10,Y(p)+4,i*20+"%",axisText+' text-anchor="end"');}
 m+=line(left,top,left,bottom,'stroke="#b8c6cc"')+line(left,bottom,right,bottom,'stroke="#b8c6cc"')+svgText(left,16,"Live birth rate",titleText);
 for(const a of ages)if(tickAge(a))m+=svgText(X(a),bottom+23,a,axisText+' text-anchor="middle"');
 m+=svgText((left+right)/2,286,"Age (years)",titleText+' text-anchor="middle"');
 if($("show-ci").checked)for(const r of rows){if(!r.ci)continue;const x=X(r.age),lo=Y(r.ci[0]),hi=Y(r.ci[1]);const props='stroke="'+colors.teal+'" stroke-width="1.5" opacity=".62"';m+=line(x,lo,x,hi,props)+line(x-4,lo,x+4,lo,props)+line(x-4,hi,x+4,hi,props);}
 if($("show-obs").checked)for(const r of rows){if(r.p===null)continue;const rad=maxRad*Math.sqrt(r.n/maxN);m+='<circle cx="'+X(r.age)+'" cy="'+Y(r.p)+'" r="'+rad+'" fill="'+colors.teal+'" opacity=".85"/>';}
 // Draw curves back to front: non-weighted, weighted, reference.
 const curve=(id,d,color,width,dash="")=>'<path data-curve="'+id+'" d="'+d+'" stroke="'+color+'" stroke-width="'+width+'" '+(dash?'stroke-dasharray="'+dash+'"':"")+' fill="none" stroke-linejoin="round" clip-path="url(#plot-clip)"/>';
 if($("show-unweighted").checked&&unweighted)m+=curve("unweighted",chartPath(unweighted.predict,Y),colors.blue,1.6);
 if($("show-fit").checked&&regression)m+=curve("weighted",chartPath(regression.predict,Y),colors.orange,3.5);
 if($("show-truth").checked){const d=Model.reference.map((r,i)=>(i?"L":"M")+X(r.age).toFixed(2)+" "+Y(r.p).toFixed(2)).join(" ");m+=curve("reference",d,colors.truth,2.4,"7 5");}
 m+=ageHits(top,bottom);el.innerHTML=m;
 $("unweighted-legend").hidden=!$("show-unweighted").checked;
}
function niceMax(v){if(v<5)return 5;const ten=10**Math.floor(Math.log10(v)),k=v/ten;return (k<=1?1:k<=2?2:k<=2.5?2.5:k<=5?5:10)*ten;}
function compact(v){return v>=1000000?+(v/1000000).toFixed(2)+"M":v>=1000?+(v/1000).toFixed(2)+"k":String(Math.round(v*100)/100);}
function renderCount(){const el=$("count-chart"),top=14,bottom=124,max=niceMax(Math.max(...rows.map(r=>Math.max(r.n,r.expected)))*1.05),Y=n=>bottom-(n/max)*(bottom-top);let m="";
 for(let i=0;i<=4;i++){const n=max*i/4;m+=line(left,Y(n),right,Y(n),'stroke="'+colors.grid+'"')+svgText(left-10,Y(n)+4,compact(n),axisText+' text-anchor="end"');}
 m+=line(left,top,left,bottom,'stroke="#b8c6cc"')+line(left,bottom,right,bottom,'stroke="#b8c6cc"');
 for(const r of rows){const a=r.age,x=X(a);m+='<rect x="'+(x-barWidth()/2)+'" y="'+Y(r.n)+'" width="'+barWidth()+'" height="'+Math.max(0,bottom-Y(r.n))+'" rx="2" fill="'+colors.bar+'"/>';if(tickAge(a))m+=svgText(x,bottom+20,a,axisText+' text-anchor="middle"');}
 m+='<path d="'+rows.map((r,i)=>(i?"L":"M")+X(r.age)+" "+Y(r.expected)).join(" ")+'" fill="none" stroke="#435b68" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>';
 m+=svgText((left+right)/2,165,"Age (years)",titleText+' text-anchor="middle"')+ageHits(top,bottom);el.innerHTML=m;
}
function renderFit(){
 const type=$("model-type").value,poly=type.startsWith("poly"),degree=poly?+type.slice(4):0,r=regression;
 $("model-method").textContent=poly?"Weighted least squares (WLS)":"Weighted nonlinear least squares (WNLSR)";
 if(poly){
  $("model-equation").innerHTML="p(x) = β<sub>0</sub>"+Array.from({length:degree},(_,i)=>" + β<sub>"+(i+1)+"</sub>x"+(i?"<sup>"+(i+1)+"</sup>":"")).join("")+" <small>x in years</small>";
 }else $("model-equation").innerHTML=type==="gompertz"?"p(x) = y<sub>0</sub> × 2<sup>−2<sup>(x−x₀)/ω</sup></sup>":"p(x) = y<sub>0</sub> / (1 + 3<sup>(x−x₀)/ω</sup>)";
 const status=$("fit-status");status.textContent=!r?"Fit unavailable":r.bound?"Boundary solution":!r.converged?"Approximate solution":"Converged";status.classList.toggle("warn",!r||r.bound||!r.converged);
 const names=poly?Array.from({length:degree+1},(_,i)=>"β<sub>"+i+"</sub>"):["y<sub>0</sub> (upper limit)","x<sub>0</sub> (half-maximum age)","ω (decay width)"];
 const units=i=>poly?(i===0?"%":i===1?"%/year":"%/year<sup>"+i+"</sup>"):(i===0?"%":"years");
 const num=(v,i)=>{
  if(v==null||!Number.isFinite(v))return "—";
  if(!poly)return i===0?(v*100).toFixed(2):v.toFixed(3);
  const q=v*100;if(q===0)return "0";
  return Math.abs(q)>=.001&&Math.abs(q)<1e5?Number(q.toPrecision(7)).toString():q.toExponential(6);
 };
 $("fit-results").innerHTML=names.map((l,i)=>{const ci=r?.displayIntervals?.[i];return "<tr><td>"+l+"</td><td>"+units(i)+"</td><td>"+num(r?.displayParams[i],i)+"</td><td>"+(ci?num(ci[0],i)+" to "+num(ci[1],i):"—")+"</td></tr>";}).join("");
 for(const [id,v,digits] of [["r2",r?.r2,4],["adj-r2",r?.adjR2,4],["sample-rmse",r?.sampleRMSE,2],["pop-rmse",r?.popRMSE,2],["auc",r?.auc,4]])$(id).textContent=v==null?"—":v.toFixed(digits);
 const warnings=[];if(!r)warnings.push("Insufficient distinct age groups or outcome variation for this fit.");else if(!r.displayIntervals)warnings.push("Parameter CIs unavailable because the solution is constrained, underdetermined, or the fit is numerically unstable.");
 if(r?.outOfRange)warnings.push("Weighted polynomial predicts outside 0–100%. Values are not truncated in the evaluation; the chart clips them to its axes.");
 if($("show-unweighted").checked&&!unweighted)warnings.push("Non-weighted fit unavailable.");else if($("show-unweighted").checked&&unweighted?.outOfRange)warnings.push("Non-weighted polynomial predicts outside 0–100%; the chart clips those values.");
 $("fit-warning").textContent=warnings.join(" ");$("fit-warning").hidden=!warnings.length;
}
function renderTable(){$("data-table").innerHTML=rows.map(r=>'<tr><td>'+r.age+'</td><td>'+fmt(r.n)+'</td><td>'+fmt(r.births)+'</td><td>'+pct(r.p)+'</td><td>'+ciText(r.ci)+'</td><td>'+pct(r.truth)+'</td><td>'+pct(regression?regression.predict(r.age):null)+'</td></tr>').join("");}
function recalculate(){const type=$("model-type").value;regression=fit(rows,type,true);unweighted=fit(rows,type,false);renderFit();renderOutcome();renderTable();}
function refresh(){pending=0;rows=sampler.sample(currentN);$("seed-label").textContent=seed;$("draw-label").textContent=draws;document.querySelectorAll("[data-n]").forEach(b=>b.classList.toggle("active",+b.dataset.n===currentN));$("full-pop").classList.toggle("active",currentN===Model.total);recalculate();renderCount();}
function setN(v){if(String(v).trim()==="")return;const n=Math.max(100,Math.min(Model.total,Math.round(Number(v))));if(!Number.isFinite(n))return;currentN=n;$("n-input").value=n;$("n-slider").value=Math.log10(n);cancelAnimationFrame(pending);pending=requestAnimationFrame(refresh);}
$("n-slider").addEventListener("input",e=>{const raw=10**Number(e.target.value),precision=10**Math.max(0,Math.floor(Math.log10(raw))-2);setN(Number(e.target.value)>=Number(e.target.max)-1e-8?Model.total:Math.round(raw/precision)*precision);});
$("n-input").addEventListener("change",e=>{setN(e.target.value);e.target.value=currentN;});
document.querySelectorAll("[data-n]").forEach(b=>b.addEventListener("click",()=>setN(b.dataset.n)));$("full-pop").addEventListener("click",()=>setN(Model.total));
$("resample").addEventListener("click",()=>{cancelAnimationFrame(pending);seed=(seed+1)>>>0;draws++;sampler.reset(seed);refresh();});
for(const id of ["show-truth","show-fit","show-obs","show-ci"])$(id).addEventListener("change",renderOutcome);
$("show-unweighted").addEventListener("change",()=>{renderOutcome();renderFit();});
$("model-type").addEventListener("change",()=>{cancelAnimationFrame(pending);refresh();});
function syncPopulationInputs(){for(const [id,key] of [["pop-mu","mu"],["pop-sigma","sigma"],["pop-min","minAge"],["pop-max","maxAge"]])$(id).value=settings[key];}
function syncPopulation(){
 const emp=Model.mode==="empirical",max=Model.total;
 $("sim-settings").hidden=emp;$("emp-settings").hidden=!emp;
 $("population-label").textContent=emp?"JSOG ART Registry population":"Simulated population";
 $("population-total").innerHTML=fmt(max)+" <small>cycles</small>";
 $("n-input").max=max;$("n-slider").max=Math.log10(max);$("slider-max").textContent=compact(max);
 $("slider-mid").textContent=compact(Math.round(Math.sqrt(100*max)));
 document.querySelectorAll("[data-n]").forEach(b=>{b.disabled=+b.dataset.n>max;});
 currentN=Math.min(currentN,max);$("n-input").value=currentN;$("n-slider").value=Math.log10(currentN);
 $("data-detail-summary").textContent="Show all "+ages.length+" age groups";
 if(!emp)syncPopulationInputs();
}
document.querySelectorAll('input[name="source"]').forEach(el=>el.addEventListener("change",()=>{if(!el.checked)return;cancelAnimationFrame(pending);Model.setMode(el.value);sampler.reset(seed);draws=1;syncPopulation();refresh();}));
$("population-form").addEventListener("submit",e=>{e.preventDefault();const values=["pop-mu","pop-sigma","pop-min","pop-max"].map(id=>String($(id).value).trim()===""?NaN:Number($(id).value));try{configurePopulation(...values);}catch(err){$("population-status").textContent=err.message;$("population-status").classList.add("error");return;}
 cancelAnimationFrame(pending);sampler.reset(seed);draws=1;syncPopulation();refresh();$("population-status").classList.remove("error");$("population-status").textContent="Population regenerated using the same seed.";});
$("csv").addEventListener("click",()=>{if(pending){cancelAnimationFrame(pending);refresh();}
 const header="Age,SampleN,LiveBirths,ObservedRate,Wilson95Lower,Wilson95Upper,ReferenceRate,WeightedFittedRate,NonWeightedFittedRate,ExpectedN,PopulationAgeN,PopulationAgeLiveBirths,Source,RegressionModel,Seed,TotalSampleN,TotalPopulationN,PopulationMu,PopulationSigma,MinAge,MaxAge";
 let lines=rows.map(r=>[r.age,r.n,r.births,r.p??"",r.ci?.[0]??"",r.ci?.[1]??"",r.truth,regression?.predict(r.age)??"",unweighted?.predict(r.age)??"",r.expected,r.popN,r.popBirths,Model.mode,$("model-type").value,seed,currentN,Model.total,settings.mu??"",settings.sigma??"",settings.minAge,settings.maxAge].join(","));
 const blob=new Blob([header+"\r\n"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"}),u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="sampling_"+Model.mode+"_"+$("model-type").value+"_N"+currentN+"_seed"+seed+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
});
syncPopulation();refresh();
