import {solve} from './solve.mjs';
import {f2,money,TIERS} from './model.mjs';
export function findChanges(c,l,cap,allowSize=true,allowExtras=false){
 const target=Math.round(cap*100),scored=[],dimensions=[],start=performance.now();
 const include=(w,d)=>{if(!dimensions.some(k=>k.w===w&&k.d===d))dimensions.push({w,d})};
 include(c.stage,c.depth);
 if(allowSize){
 let low=Math.max(3,Math.round(c.stage*.52*2)/2);
 for(let i=1;i<=5;i++){
 const w=f2(Math.min(c.stage,Math.round((c.stage-(c.stage-low)*i/5)*2)/2));
 include(w,c.depth);include(w,Math.min(c.depth,Math.max(1.5,Math.round(c.depth*(1-i*.084)*2)/2)))
 }
 }
 let extras=[{}];
 if(allowExtras){if(c.wall)extras.push({wall:false});if(c.tea)extras.push({tea:false});if(c.wall&&c.tea)extras.push({wall:false,tea:false})}
 let tested=0;
 for(const ex of extras)for(const {w,d} of dimensions){
 let a={...c,...ex,budget:cap,stage:w,depth:d,strategy:'auto'};
 let sol=solve(a);tested+=3;
 if(sol.problem)continue;
 for(const o of sol.options){
 let rank={plus:0,balance:1,eco:2}[o.tier],cost=o.total;
 let lost=(c.tea&&!a.tea?1:0)+(c.wall&&!a.wall?1:0);
 let lostRoom=1-w*d/(c.stage*c.depth);
 let changes=[];
 if(w!==c.stage||d!==c.depth)changes.push(`舞台调到 ${w} × ${d} m`);
 if(c.wall&&!a.wall)changes.push('去掉合影墙');if(c.tea&&!a.tea)changes.push('去掉茶歇台');
 if(o.tier!==l.tier)changes.push('改为'+TIERS[o.tier]+'配置');
 if(!changes.length)changes.push('保留现有配置');
 scored.push({sol:o,qty:sol.served,cfg:{...a,strategy:o.tier},cost,rank,lost,lostRoom,changes,penalty:lost*10+lostRoom*3+rank*.55,screen:o.screen});
 }
 }
 const valid=scored.filter(k=>k.cost<=target),choices=[];
 const best=(list,name,sort)=>{let o=list.sort(sort)[0];if(o&&!choices.find(k=>k.cost===o.cost&&k.cfg.stage===o.cfg.stage&&k.cfg.depth===o.cfg.depth))choices.push({...o,reason:name})};
 const score=(a,b)=>a.penalty-b.penalty||a.cost-b.cost;
 if(valid.length){
 best(valid,'优先保留需求',score);
 best(valid.filter(k=>k.screen==='LED'),'保留 LED 主屏',(a,b)=>a.lost-b.lost||a.lostRoom-b.lostRoom||a.rank-b.rank);
 best(valid.filter(k=>!k.lostRoom),'保留舞台尺寸',score);
 best(valid,'本轮费用最低',(a,b)=>a.cost-b.cost);
 }else best(scored,'本轮最低，仍超目标',(a,b)=>a.cost-b.cost);
 return {choices,tested,count:valid.length,time:performance.now()-start}
}
