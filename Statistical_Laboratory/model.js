(function(root){
"use strict";
const MIN_AGE=25, MAX_AGE=45, TOTAL=10000000, TRUE_PARAMS=[.55,39,4], ages=Array.from({length:21},(_,i)=>MIN_AGE+i);
const gompertz=(a,[y0,x0,w])=>y0*Math.exp(-Math.LN2*Math.exp(Math.log(3)*(a-x0)/w));
const ideal=ages.map(a=>Math.exp(-.5*((a-38)/3.7)**2));
const sum=ideal.reduce((a,b)=>a+b,0);
const exact=ideal.map(v=>v/sum*TOTAL);
const counts=exact.map(Math.floor);
let remainder=TOTAL-counts.reduce((a,b)=>a+b,0);
const sorted=exact.map((v,i)=>[v-counts[i],i]).sort((a,b)=>b[0]-a[0]);
for(let i=0;i<remainder;i++) counts[sorted[i][1]]++;
const population=ages.map((age,i)=>({age,n:counts[i],p:gompertz(age,TRUE_PARAMS),births:Math.round(counts[i]*gompertz(age,TRUE_PARAMS))}));
function rng(seed){let x=seed>>>0;return ()=>{x=(x+0x6D2B79F5)>>>0;let t=Math.imul(x^(x>>>15),1|x);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;}}
class Sampler{
 constructor(seed=42){this.arr=new Uint8Array(TOTAL);this.n=new Uint32Array(21);this.b=new Uint32Array(21);this.reset(seed);}
 reset(seed){this.seed=seed;this.rand=rng(seed);this.cursor=0;this.high=0;this.n.fill(0);this.b.fill(0);let offset=0;for(let i=0;i<21;i++){const row=population[i];this.arr.fill(2*i,offset,offset+row.n-row.births);this.arr.fill(2*i+1,offset+row.n-row.births,offset+row.n);offset+=row.n;}}
 sample(target){target=Math.round(Math.max(0,Math.min(TOTAL,target)));const v=this.arr, ns=this.n, bs=this.b;while(this.cursor<target){const i=this.cursor;if(i>=this.high){const j=i+Math.floor(this.rand()*(TOTAL-i));const tmp=v[i];v[i]=v[j];v[j]=tmp;this.high=i+1;}const code=v[i];ns[code>>1]++;bs[code>>1]+=code&1;this.cursor++;}
 while(this.cursor>target){const code=v[--this.cursor];ns[code>>1]--;bs[code>>1]-=code&1;}return ages.map((age,i)=>({age,n:ns[i],births:bs[i],p:ns[i]?bs[i]/ns[i]:null,ci:ns[i]?wilson(bs[i],ns[i]):null,truth:population[i].p,expected:population[i].n*target/TOTAL}));}
}
function wilson(k,n){if(!n)return null;const z=1.959963984540054,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;return [Math.max(0,c-h),Math.min(1,c+h)];}
function solve3(M,b){let a=M.map((r,i)=>[...r,b[i]]);for(let j=0;j<3;j++){let best=j;for(let i=j+1;i<3;i++)if(Math.abs(a[i][j])>Math.abs(a[best][j]))best=i;[a[best],a[j]]=[a[j],a[best]];if(Math.abs(a[j][j])<1e-13)return null;const p=a[j][j];for(let k=j;k<4;k++)a[j][k]/=p;for(let i=0;i<3;i++)if(i!==j){const q=a[i][j];for(let k=j;k<4;k++)a[i][k]-=q*a[j][k];}}return a.map(r=>r[3]);}
function fit(rows){const valid=rows.filter(r=>r.n>0);const n=valid.reduce((s,r)=>s+r.n,0);if(valid.length<4||!n)return null;const births=valid.reduce((s,r)=>s+r.births,0);if(births===0||births===n)return null;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const bounds=[[.001,1],[20,60],[.25,30]];
 const cost=p=>valid.reduce((s,r)=>s+r.n/n*(r.p-gompertz(r.age,p))**2,0);
 let best=null;
 for(const start of [[.55,39,4],[.65,37,6],[.4,41,2.5]]){
  let p=start.slice(),c=cost(p),lm=.001,converged=false;
  for(let it=0;it<150;it++){
   const H=Array.from({length:3},()=>[0,0,0]),g=[0,0,0];
   for(const r of valid){const [A,x,w]=p;const k=Math.log(3)*(r.age-x)/w, exp=Math.exp(k),v=gompertz(r.age,p),res=r.p-v,weight=r.n/n;
    const prod=Number.isFinite(exp)?v*Math.LN2*exp:0;
    const d=[v/A,prod*Math.log(3)/w,prod*Math.log(3)*(r.age-x)/(w*w)];
    for(let j=0;j<3;j++){g[j]+=weight*d[j]*res;for(let l=0;l<3;l++)H[j][l]+=weight*d[j]*d[l];}
   }
   for(let j=0;j<3;j++)H[j][j]+=lm*Math.max(H[j][j],1e-8);
   const delta=solve3(H,g);if(!delta)break;
   const q=p.map((v,i)=>clamp(v+delta[i],...bounds[i])),nc=cost(q);
   if(nc<c){const improvement=c-nc;p=q;c=nc;lm=Math.max(1e-10,lm/3);if(improvement<1e-13||Math.max(...delta.map(Math.abs))<1e-7){converged=true;break;}}
   else{if(Math.abs(nc-c)<1e-14&&Math.max(...p.map((v,i)=>Math.abs(q[i]-v)))<1e-6){converged=true;break;}lm*=5;if(lm>1e12)break;}
  }
  if(!best||c<best.cost){best={params:p,cost:c,converged:converged,bound:p.some((v,i)=>Math.abs(v-bounds[i][0])<1e-6||Math.abs(v-bounds[i][1])<1e-6)};}
 }
 return best;
}
const api={ages,TOTAL,TRUE_PARAMS,population,gompertz,Sampler,wilson,fit};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.Model=api;
})(typeof globalThis!=="undefined"?globalThis:this);
