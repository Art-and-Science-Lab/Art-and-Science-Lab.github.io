(function(root){
"use strict";
const TOTAL=10000000, TRUE_PARAMS=Object.freeze([.50,40,2.5]);
const defaults=Object.freeze({mu:38,sigma:3.7,minAge:25,maxAge:45});
// Source: user-supplied JSOG.xlsx, Sheet1 (Age, N, LB). No personal records.
const JSOG=Object.freeze([
[27,1025,442],[28,1813,782],[29,2893,1245],[30,4081,1738],[31,5311,2193],
[32,6387,2605],[33,7499,2880],[34,8603,3271],[35,9168,3386],[36,9608,3335],
[37,10476,3379],[38,10936,3174],[39,11130,2858],[40,10530,2307],[41,8864,1594],
[42,7584,1101],[43,5165,532],[44,3056,203],[45,1545,82]
].map(Object.freeze));
const ages=[], population=[], settings={...defaults};
let mode="simulated", total=TOTAL, simulated={...defaults}, reference=Object.freeze([]);
const gompertz=(a,[y0,x0,w])=>y0*Math.exp(-Math.LN2*Math.exp(Math.LN2*(a-x0)/w));
const logistic=(a,[y0,x0,w])=>y0/(1+Math.exp(Math.log(3)*(a-x0)/w));
const sum=a=>a.reduce((s,v)=>s+v,0);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function configurePopulation(mu,sigma,minAge,maxAge){
 if(![mu,sigma,minAge,maxAge].every(Number.isFinite)||!Number.isInteger(minAge)||!Number.isInteger(maxAge)||minAge<0||maxAge>100||minAge>=maxAge||mu<minAge||mu>maxAge||sigma<.1||sigma>100)throw new Error("Use integer ages 0–100 (minimum < maximum), a mean within the age range, and SD 0.1–100.");
 const newAges=Array.from({length:maxAge-minAge+1},(_,i)=>minAge+i);
 const ideal=newAges.map(a=>Math.exp(-.5*((a-mu)/sigma)**2));
 const s=sum(ideal), exact=ideal.map(v=>v/s*TOTAL), counts=exact.map(Math.floor);
 const remaining=TOTAL-sum(counts), sorted=exact.map((v,i)=>[v-counts[i],i]).sort((a,b)=>b[0]-a[0]);
 for(let i=0;i<remaining;i++)counts[sorted[i][1]]++;
 const newPopulation=newAges.map((age,i)=>{const p=gompertz(age,TRUE_PARAMS);return Object.freeze({age,n:counts[i],p,births:Math.round(counts[i]*p)});});
 // Reference is generated once for this population configuration, not fitted to any sample.
 reference=Object.freeze(Array.from({length:401},(_,i)=>{const age=minAge+(maxAge-minAge)*i/400;return Object.freeze({age,p:gompertz(age,TRUE_PARAMS)});}));
 ages.splice(0,ages.length,...newAges);population.splice(0,population.length,...newPopulation);
 Object.assign(settings,{mu,sigma,minAge,maxAge});simulated={...settings};mode="simulated";total=TOTAL;
}
function setMode(next){
 if(next==="simulated"){configurePopulation(...["mu","sigma","minAge","maxAge"].map(k=>simulated[k]));return;}
 if(next!=="empirical")throw Error("Unknown population.");
 const p=JSOG.map(([age,n,births])=>Object.freeze({age,n,births,p:births/n}));
 reference=Object.freeze(p.map(r=>Object.freeze({age:r.age,p:r.p})));
 ages.splice(0,ages.length,...p.map(r=>r.age));population.splice(0,population.length,...p);
 Object.assign(settings,{mu:null,sigma:null,minAge:p[0].age,maxAge:p[p.length-1].age});mode=next;total=sum(p.map(r=>r.n));
}
configurePopulation(defaults.mu,defaults.sigma,defaults.minAge,defaults.maxAge);
function rng(seed){let x=seed>>>0;return ()=>{x=(x+0x6D2B79F5)>>>0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;}}
class Sampler{
 constructor(seed=42){this.reset(seed);}
 reset(seed){this.seed=seed;this.rand=rng(seed);this.cursor=0;this.high=0;this.total=total;
 this.arr=new Uint8Array(total);this.groups=population.map(r=>({...r}));this.n=new Uint32Array(ages.length);this.b=new Uint32Array(ages.length);
 let offset=0;for(let i=0;i<this.groups.length;i++){const row=this.groups[i];this.arr.fill(2*i,offset,offset+row.n-row.births);this.arr.fill(2*i+1,offset+row.n-row.births,offset+row.n);offset+=row.n;}}
 sample(target){target=Math.round(clamp(target,0,this.total));const v=this.arr,ns=this.n,bs=this.b;
 while(this.cursor<target){const i=this.cursor;if(i>=this.high){const j=i+Math.floor(this.rand()*(this.total-i)),tmp=v[i];v[i]=v[j];v[j]=tmp;this.high=i+1;}const code=v[i];ns[code>>1]++;bs[code>>1]+=code&1;this.cursor++;}
 while(this.cursor>target){const code=v[--this.cursor];ns[code>>1]--;bs[code>>1]-=code&1;}
 return this.groups.map((r,i)=>({age:r.age,n:ns[i],births:bs[i],p:ns[i]?bs[i]/ns[i]:null,ci:ns[i]?wilson(bs[i],ns[i]):null,truth:r.p,expected:r.n*target/this.total,popN:r.n,popBirths:r.births}));}
}
function wilson(k,n){if(!n)return null;const z=1.959963984540054,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [Math.max(0,c-h),Math.min(1,c+h)];}
function solve(M,b){const n=b.length,a=M.map((r,i)=>[...r,b[i]]),scale=Math.max(...M.flat().map(Math.abs));if(!scale)return null;
 for(let j=0;j<n;j++){let best=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[best][j]))best=i;[a[best],a[j]]=[a[j],a[best]];if(Math.abs(a[j][j])<scale*1e-13)return null;const p=a[j][j];for(let k=j;k<=n;k++)a[j][k]/=p;for(let i=0;i<n;i++)if(i!==j){const q=a[i][j];for(let k=j;k<=n;k++)a[i][k]-=q*a[j][k];}}return a.map(r=>r[n]);}
function tCritical(df){const table=[0,12.7062,4.30265,3.18245,2.77645,2.57058,2.44691,2.36462,2.306,2.26216,2.22814,2.20099,2.17881,2.16037,2.14479,2.13145,2.11991,2.10982,2.10092,2.09302,2.08596,2.07961,2.07387,2.06866,2.06390,2.05954,2.05553,2.05183,2.04841,2.04523,2.04227];if(df<=0)return NaN;if(df<=30)return table[df];const z=1.95996398454;return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df**2);}
function fit(rows,type="gompertz",weighted=true){
 const valid=rows.filter(r=>r.n>0), m=valid.length, n=sum(valid.map(r=>r.n)), poly=type.startsWith("poly"), degree=poly?Number(type.slice(4)):0,k=poly?degree+1:3;
 if(m<k||!n)return null;
 const weights=valid.map(r=>weighted?r.n/n:1/m);
 const center=(rows[0].age+rows.at(-1).age)/2,scale=Math.max(1,(rows.at(-1).age-rows[0].age)/2);
 const basis=a=>Array.from({length:k},(_,j)=>((a-center)/scale)**j);
 const fn=poly?(a,p)=>sum(basis(a).map((v,j)=>v*p[j])):type==="logistic"?logistic:gompertz;
 function gradient(a,p){
  if(poly)return basis(a);
  const [A,x,w]=p, v=fn(a,p), b=type==="logistic"?Math.log(3):Math.LN2;
  const z=b*(a-x)/w;
  const d=type==="logistic"?v*(1-v/A):(z>50?0:v*Math.LN2*Math.exp(z));
  return [v/A,d*b/w,d*b*(a-x)/(w*w)];
 }
 const cost=p=>sum(valid.map((r,i)=>weights[i]*(r.p-fn(r.age,p))**2));
 function system(p){
  const H=Array.from({length:k},()=>Array(k).fill(0)),g=Array(k).fill(0);
  valid.forEach((r,i)=>{const d=gradient(r.age,p),res=r.p-fn(r.age,p),w=weights[i];for(let j=0;j<k;j++){g[j]+=w*d[j]*res;for(let l=0;l<k;l++)H[j][l]+=w*d[j]*d[l];}});return {H,g};
 }
 let best;
 if(poly){const {H,g}=system(Array(k).fill(0)),p=solve(H,g);if(!p)return null;best={params:p,cost:cost(p),converged:true,bound:false};}
 else{
  const births=sum(valid.map(r=>r.births));if(births===0||births===n)return null;
  const lo=rows[0].age,hi=rows.at(-1).age,span=hi-lo;
  const bounds=[[.000001,1],[lo-span,hi+span],[.05,Math.max(30,span*5)]];
  const top=clamp(Math.max(...valid.map(r=>r.p)),.01,.99);
  const mid=valid.reduce((a,r)=>Math.abs(r.p-top/2)<Math.abs(a.p-top/2)?r:a).age;
  for(const start of [TRUE_PARAMS,[top,mid,Math.max(1,span/5)],[top,lo+span*.7,Math.max(1,span/3)],[Math.min(1,top*1.2),center,Math.max(.5,span/10)]]){
   let p=start.map((v,i)=>clamp(v,...bounds[i])),c=cost(p),lm=.001,converged=false;
   for(let it=0;it<200;it++){
    const {H,g}=system(p);for(let j=0;j<k;j++)H[j][j]+=lm*Math.max(H[j][j],1e-10);
    const delta=solve(H,g);if(!delta)break;
    const q=p.map((v,i)=>clamp(v+delta[i],...bounds[i])),nc=cost(q);
    if(nc<c){const improvement=c-nc;p=q;c=nc;lm=Math.max(1e-12,lm/3);if(improvement<1e-14||Math.max(...delta.map(Math.abs))<1e-8){converged=true;break;}}
    else{if(Math.abs(nc-c)<1e-14&&Math.max(...p.map((v,i)=>Math.abs(q[i]-v)))<1e-6){converged=true;break;}lm*=5;if(lm>1e14)break;}
   }
   const bound=p.some((v,i)=>Math.abs(v-bounds[i][0])<1e-6||Math.abs(v-bounds[i][1])<1e-6);
   if(!best||c<best.cost)best={params:p,cost:c,converged,bound};
  }
 }
 const p=best.params,predict=a=>fn(a,p),df=m-k;
 // Fit numerically in z=(age-center)/scale, but display the equivalent
 // polynomial in raw age (years). Transform both coefficients and their covariance.
 function choose(n,i){let v=1;for(let j=1;j<=i;j++)v*= (n-j+1)/j;return v;}
 const transform=Array.from({length:k},(_,i)=>Array.from({length:k},(_,j)=>
   poly?(j<i?0:choose(j,i)*(-center)**(j-i)/scale**j):(i===j?1:0)));
 const displayParams=transform.map(row=>sum(row.map((v,j)=>v*p[j])));
 let intervals=null,displayIntervals=null;
 if(df>0&&!best.bound&&best.converged){
  const {H}=system(p),t=tCritical(df),variance=best.cost/df;
  const makeIntervals=(params,T)=>{
   // Var(T b) = variance * T H^{-1} T^T; use full covariance, not endpoint conversion.
   const diag=T.map(row=>{const v=solve(H,row);return v?sum(row.map((a,j)=>a*v[j])):NaN;});
   return diag.every(v=>Number.isFinite(v)&&v>=0)?params.map((v,i)=>{const e=t*Math.sqrt(variance*diag[i]);return [v-e,v+e];}):null;
  };
  intervals=makeIntervals(p,p.map((_,i)=>p.map((_,j)=>i===j?1:0)));
  displayIntervals=makeIntervals(displayParams,transform);
 }
 const mean=sum(valid.map((r,i)=>weights[i]*r.p)),sst=sum(valid.map((r,i)=>weights[i]*(r.p-mean)**2));
 const r2=sst>1e-16?1-best.cost/sst:null;
 const adjR2=r2!==null&&df>0?1-(1-r2)*(m-1)/df:null;
 const popRMSE=Math.sqrt(sum(rows.map(r=>(predict(r.age)-r.truth)**2))/rows.length)*100;
 const outOfRange=Array.from({length:401},(_,i)=>predict(rows[0].age+(rows.at(-1).age-rows[0].age)*i/400)).some(v=>v<0||v>1);
 return {...best,type,weighted,predict,center,scale,intervals,displayParams,displayIntervals,df,r2,adjR2,sampleRMSE:Math.sqrt(best.cost)*100,popRMSE,auc:auc(valid,predict),outOfRange};
}
function auc(rows,predict){const scored=rows.map(r=>({score:predict(r.age),p:r.births,q:r.n-r.births})).sort((a,b)=>a.score-b.score);const P=sum(scored.map(r=>r.p)),Q=sum(scored.map(r=>r.q));if(!P||!Q)return null;let pairs=0,neg=0;
 for(let i=0;i<scored.length;){let j=i,p=0,q=0;while(j<scored.length&&Math.abs(scored[j].score-scored[i].score)<1e-12){p+=scored[j].p;q+=scored[j].q;j++;}pairs+=p*(neg+q/2);neg+=q;i=j;}return pairs/(P*Q);}
const api={ages,TOTAL,TRUE_PARAMS,JSOG,population,settings,defaults,configurePopulation,setMode,gompertz,logistic,Sampler,wilson,fit,auc,get total(){return total;},get mode(){return mode;},get reference(){return reference;}};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.Model=api;
})(typeof globalThis!=="undefined"?globalThis:this);
