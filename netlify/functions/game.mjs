import {getStore} from '@netlify/blobs';
import {randomUUID} from 'node:crypto';
export default async (req)=>{
 const store=getStore({name:'club',consistency:'strong'}); const out=(v,s=200)=>Response.json(v,{status:s,headers:{'Cache-Control':'no-store'}});
 try {const b=req.method==='POST'?await req.json():Object.fromEntries(new URL(req.url).searchParams); const room=String(b.room||'').toUpperCase(); if(!/^[A-Z0-9]{6}$/.test(room))return out({error:'Неверный код комнаты'},400);
 const key=room+'/state'; let state=await store.get(key,{type:'json'});
 if(b.action==='create'){if(state)return out({error:'Комната уже существует'},409); state={secret:randomUUID(),phase:'lobby',index:0}; await store.setJSON(key,state);return out({secret:state.secret});}
 if(!state)return out({error:'Комната не найдена'},404); const host=b.secret===state.secret;
 if(b.action==='control'){if(!host)return out({error:'Нет доступа'},403); if(!['lobby','question','reveal','slides','goals','finish'].includes(b.phase))return out({error:'Неверный этап'},400);state={...state,phase:b.phase,index:Math.max(0,Math.min(34,Number(b.index)||0))};await store.setJSON(key,state);}
 if(b.action==='join'){const id=randomUUID();await store.setJSON(room+'/p/'+id,{id,name:String(b.name||'').trim().slice(0,60)||'Гость'});return out({id});}
 const id=String(b.id||''); const valid=/^[a-f0-9-]{36}$/.test(id); const player=valid?await store.get(room+'/p/'+id,{type:'json'}):null;
 if(b.action==='answer'){if(!player||state.phase!=='question'||Number(b.index)!==state.index)return out({error:'Ответ уже не принимается'},409);const k=room+'/a/'+state.index+'/'+id;if(await store.get(k))return out({error:'Ответ уже принят'},409);await store.setJSON(k,{id,index:state.index,value:String(b.value).slice(0,500)});}
 if(b.action==='goals'){if(!player||state.phase!=='goals')return out({error:'Сейчас цели не принимаются'},409);await store.setJSON(room+'/g/'+id,{id,values:b.values.map(v=>String(v).slice(0,2000)).slice(0,6)});}
 const read=async prefix=>{const {blobs}=await store.list({prefix:room+'/'+prefix});return (await Promise.all(blobs.map(x=>store.get(x.key,{type:'json'})))).filter(Boolean)};
 const [players,all,goals]=await Promise.all([read('p/'),read('a/'),read('g/')]); const answers=all.filter(a=>host||a.id===id||a.index<state.index&&['question','reveal'].includes(state.phase)||['slides','goals','finish'].includes(state.phase)||state.phase==='reveal'&&a.index===state.index);return out({phase:state.phase,index:state.index,players,answers,answered:all.filter(a=>a.index===state.index).map(a=>a.id),goals:goals.filter(g=>host||g.id===id),goalCount:goals.length});
 }catch(e){return out({error:'Ошибка сервера: '+e.message},500)}
};
