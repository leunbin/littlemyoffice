import React,{useState} from 'react';
import {DEPTS} from './departments.js';
import {grade,grades,salary,payroll,occupied,personnelAction,cash} from './personnel.js';

export default function Personnel({sim:s,open,onSelect}){
 const [dept,choose]=useState(0),[id,select]=useState(null);
 const team=s.employees.filter(e=>e.dept===dept);
 const person=team.find(e=>e.id===id)??team[0];
 const o=s.office,full=occupied(s,dept);
 const hire=o.requests.find(r=>r.target===dept&&!r.joined&&r.status==='승인');
 return <div className="executive personnel">
 <h2>인사관리</h2>
 <p>재직 {s.employees.length}명　일 인건비 {payroll(s)}만 원</p>
 <label className="choice-field">부서<select value={dept} onChange={e=>choose(+e.target.value)}>{DEPTS.map((d,i)=><option key={i} value={i}>{d.name}</option>)}</select></label>
 <section><strong>충원　{team.length} / 5명 · 빈자리 {5-team.length}석</strong>
 <p>{hire?.joined?hire.candidate+' · DAY '+hire.joined+' 입사':hire?hire.candidate+(hire.ready?' · 다음 출근일 입사':' · 인사팀 안내 대기'):o.recruit!=null?DEPTS[o.recruit].name+' · 다음 출근일 첫 면접 예약':full?'빈자리가 없습니다.':'다음 출근일의 첫 면접을 이 부서에 배정합니다.'}</p>
 {!full&&<button disabled={o.recruit!=null&&o.recruit!==dept} onClick={()=>o.recruit=o.recruit===dept?null:dept}>{o.recruit===dept?'예약 취소':'충원 신청'}</button>}
 <button onClick={()=>open('hiring')}>면접</button><button onClick={()=>open('approval')}>결재함</button></section>
 <label className="choice-field">직원<select value={person.id} onChange={e=>select(+e.target.value)}>{team.map(e=><option key={e.id} value={e.id}>{e.name} · {grades[grade(e)]} {e.role==='팀장'?'(팀장)':''}</option>)}</select></label>
 <Employee key={person.id+'-'+s.day} e={person} s={s} follow={onSelect}/>
 </div>
}
function Employee({e,s,follow}){
 const [amount,edit]=useState(100),[offer,propose]=useState(salary(e)+100),[result,report]=useState(''),[confirm,set]=useState(null);
 const actions={fire:'해고',call:'대표실 호출',promote:'승진',raise:'연봉 제안',bonus:'성과급 지급'};
 const button=(type,value)=><button disabled={!!e.fireDay||s.mode!=='working'||e[type+'Day']===s.day} onClick={()=>{set({type,value});report('')}}>{e[type+'Day']===s.day?'오늘 처리 완료':actions[type]}</button>;
 return <>
 <section><strong>{e.name}　{grades[grade(e)]} · 연봉 {salary(e).toLocaleString()}만 원</strong>
 <p>{e.state}　<button disabled={!e.visible} onClick={()=>follow(e.id)}>위치 보기</button></p>
 {grade(e)<grades.length-1&&<div className="hr-line"><span>{grades[grade(e)+1]} · 연봉 {Math.ceil(salary(e)*1.08/10)*10}만 원</span>{button('promote')}</div>}
 <label>제안 연봉 (만 원)<input type="number" min={salary(e)+1} value={offer} onChange={ev=>{set(null);propose(ev.target.value)}}/>{button('raise',+offer)}</label>
 <label>성과급 (만 원)<input type="number" min="1" max="1000" value={amount} onChange={ev=>{set(null);edit(ev.target.value)}}/>{button('bonus',+amount)}</label>
 <div className="hr-line">{button('call')}<span className="danger">{button('fire')}</span></div>
 {e.fireDay&&<p>다음 출근일에 해고 처리됩니다.</p>}
 <p>가용 자금 {cash(s.office).toLocaleString()}만 원 · 성과급 지급 시 에너지 +20, 오늘 프로젝트 기여도 +15%</p>
 {s.mode!=='working'&&<p>출근 후 인사 처리가 가능합니다.</p>}
 {confirm&&<div className="hr-confirm">{e.name} · {actions[confirm.type]} {confirm.type==='fire'&&'확정 시 다음 출근일부터 명단에서 제외됩니다. 팀장 해고 시 남은 직원이 팀장을 맡습니다.'} {confirm.value!=null?confirm.value+'만 원':''}
 <div><button className="primary" onClick={()=>{report(personnelAction(s,e,confirm.type,confirm.value));set(null);propose(salary(e)+100)}}>확정</button><button onClick={()=>set(null)}>취소</button></div></div>}
 <div role="status">{result}</div></section>
 <h3>인사 이력</h3>{e.history?.map((h,i)=><p key={i}>D{h.day}　{h.title}</p>)??<p>처리 이력이 없습니다.</p>}
 </>
}
