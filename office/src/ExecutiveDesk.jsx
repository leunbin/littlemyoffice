import React,{useState,useEffect} from 'react';
import {executiveOffice,delegate,decide,businessTime,DEPTS,getMeetingName} from './simulation.js';
import './desk.css';
import Personnel from './Personnel.jsx';
import {occupied,payroll} from './personnel.js';

const menus={brief:'오늘',approval:'결재함',mail:'메일',hr:'인사',sales:'영업',minutes:'회의록',finance:'재무',projects:'프로젝트',hiring:'채용',calendar:'캘린더',manage:'업무 지시',overview:'회사 현황',events:'운영 일정',schedule:'회의실',people:'직원',facilities:'시설 · 활동'};
const paths={
 brief:'M3 10L12 3l9 7v11h-6v-7H9v7H3Z',
 mail:'M2 5h20v14H2ZM2 6l10 8L22 6',
 calendar:'M3 5h18v16H3ZM3 10h18M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2',
 approval:'M15 4h4v17H5V4h4M9 2h6v5H9Zm-1 12 3 3 5-6',
 hr:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM4 21c0-10 16-10 16 0Z',
 finance:'M3 20V4m0 16h18M7 16l4-6 4 2 6-8',
 projects:'M2 5h8l2 3h10v12H2Z',
 people:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21c0-9 12-9 12 0M15 4q7 4 0 8m1 2q6 0 6 7',
 minutes:'M5 2h14v20H5ZM9 8h6m-6 4h6m-6 4h4',
 overview:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z'
};
function Glyph({id}){return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={paths[id]||paths[({sales:'finance',hiring:'people',manage:'approval',events:'calendar',schedule:'calendar',facilities:'overview'})[id]]}/></svg>}
const money=n=>n.toLocaleString('ko-KR')+'만 원';
export function DeskHeader({sim,tab,setTab,wide,expandDesk}){
 const o=executiveOffice(sim),[more,setMore]=useState(false);
 useEffect(()=>setMore(false),[wide,tab]);
 const counts={approval:o.requests.filter(r=>!r.status).length,mail:o.mail.filter(m=>!m.read).length};
 const latest=o.mail[0], [notice,notify]=useState(null);
 useEffect(()=>{
  if(!latest||latest.read)return;
  notify(latest);
  const timer=setTimeout(()=>notify(null),5500);
  return ()=>clearTimeout(timer);
 },[latest]);
 const groups=[['대표 업무','brief','approval','mail','calendar'],['사업 관리','sales','projects','finance','minutes'],['조직 관리','hr','hiring','manage','people'],['사무실','overview','events','schedule','facilities']];
 const link=id=><button key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setMore(false)}}>{wide&&<Glyph id={id}/>}{menus[id]}{!!counts[id]&&<em>{counts[id]}</em>}</button>;
 return <>
 {wide&&<div className="system-bar"><b>대표 PC</b>{['brief','mail','calendar','hr'].map(id=><button key={id} onClick={ev=>{ev.currentTarget.closest('.desk-wide').classList.remove('minimized');setTab(id)}}>{menus[id]}</button>)}<time>DAY {sim.day}　{businessTime(sim.time)}</time><button aria-label="대표 PC 닫기" onClick={()=>expandDesk(false)}>종료</button></div>}
 <header>{wide?<div className="lights">
 <button title="닫기" onClick={()=>expandDesk(false)}/>
 <button title="최소화" onClick={()=>document.querySelector('.desk-wide').classList.toggle('minimized')}/>
 <button title="창 크기 전환" onClick={()=>document.querySelector('.desk-wide').classList.toggle('zoom')}/>
 </div>:<span className="desk-mark" aria-hidden="true">▥</span>}<strong>{wide?menus[tab]:"대표 PC"}</strong>{!wide&&<><small>{menus[tab]}</small><button aria-label={wide?'대표 PC 닫기':'대표 PC 확장'} onClick={()=>{setMore(false);expandDesk(!wide)}}>{wide?'닫기 ×':'확장 ↗'}</button></>}</header>
 <nav aria-label="대표 업무" className="desk-nav compact-nav">
 {['brief','approval','mail','hr'].map(link)}
 <button aria-expanded={more} onClick={()=>setMore(!more)}>{more?'닫기 ×':'전체 메뉴'}</button>
 </nav>
 <nav className={'menu-library'+(more?' open':'')} aria-label="전체 메뉴">
 {groups.map(([name,...ids])=><section key={name}><h3>{name}</h3>{ids.map(link)}</section>)}
 </nav>
 {wide&&<div className="dock">{['brief','mail','calendar','approval','projects','hr','finance'].map(id=><button key={id} title={menus[id]} aria-pressed={tab===id} onClick={ev=>{ev.currentTarget.closest('.desk-wide').classList.remove('minimized');setTab(id)}}>{id==='calendar'?<span>DAY<b>{sim.day}</b></span>:<Glyph id={id}/>}{!!counts[id]&&<em>{counts[id]}</em>}</button>)}</div>}
 {notice&&!notice.read&&tab!=='mail'&&!more&&<button className="desk-alert" onClick={()=>{notify(null);setTab('mail')}}>새 메일 · {notice.title}　›</button>}
 </>;
}
function saveDocument(event,title){
 const content=event.currentTarget.closest('section').cloneNode(true);
 content.querySelectorAll('button,a').forEach(el=>el.remove());
 const doc=document.implementation.createHTMLDocument(title);
 const css=doc.createElement('style');
 css.textContent='body{max-width:740px;margin:48px auto;padding:32px;color:#242538;font:15px/1.75 system-ui;border-top:6px solid #6959ae}h2{font-size:26px}small{color:#5d6076}blockquote{margin:25px 0;padding:18px;background:#f2efff}h3{color:#58469a;border-bottom:1px solid #ddd;padding-bottom:6px;break-after:avoid}p{break-inside:avoid}@page{size:A4;margin:18mm}@media print{body{margin:0;padding:0}}';
 doc.head.append(css);
 doc.body.append(content);
 const url=URL.createObjectURL(new Blob(['<!doctype html><meta charset="utf-8">',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;link.download=title+'.html';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function Report({data}){
 if(!data)return null;
 const lines=[data.title,'수신 · 대표이사     작성 · '+data.author+'     '+data.issued,'요약',data.summary,...data.sections.flatMap(([title,rows])=>['',title,...rows])];
 return <details className="report"><summary>후속 보고서 열기</summary>
 <section><small>경영회의 자료　 /　 {data.issued}</small><h2>{data.title}</h2><small>수신 · 대표이사　작성 · {data.author}</small>
 <blockquote>{data.summary}</blockquote>
 {data.sections.map(([title,rows],i)=><div key={title}><h3>0{i+1}　{title}</h3>{rows.map((row,k)=><p key={k}>{row}</p>)}</div>)}
 <button className="primary" onClick={event=>saveDocument(event,data.title)}>인쇄용 문서 저장</button>　<a download={data.title+'.txt'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent('\ufeff'+lines.join('\r\n'))}>보고서 저장 (.txt)</a>
 </section></details>
}
export function ExecutiveDesk({sim:s,tab,open,onSelect}){
 const o=executiveOffice(s),pending=o.requests.filter(r=>!r.status);
 const agenda=[...s.interviews,...s.clientMeetings,...s.schedule].sort((a,b)=>a.at-b.at);
 const active=agenda.filter(m=>!['완료','취소','done','cancelled'].includes(m.status));
 const job=id=>o.jobs.find(j=>j.id===id);
 const status=j=>j.done?'완료':s.employees.some(e=>e.assignment==='office-'+j.id)?'진행 중':'대기';
 const row=m=><button key={m.id} className="desk-row" onClick={()=>open(m.company?'sales':m.kind?'schedule':'hiring')}><time>{businessTime(m.at)}</time>{m.company|| (m.kind?getMeetingName(m):m.name+' 면접')}<small>{{waiting:'예정',done:'완료',active:'회의 중',gathering:'이동 중',cancelled:'취소'}[m.status]||m.status} ›</small></button>;
 const request=r=><article key={r.id}>
  <small>DAY {r.day} · {DEPTS[r.dept].name}　{r.status||'결재 대기'}</small>
  <h2>{r.title}</h2>{r.amount&&<strong>{money(r.amount)}</strong>}<p>{r.detail}</p>{r.kind==='hire'&&!r.status&&<p>{occupied(s,r.target)?'충원 마감':'연봉 3,200만 원 · 인사팀 안내 완료 후 다음 출근일 입사'}</p>}
  {r.status?<p>{job(r.id+'-'+r.status)&&status(job(r.id+'-'+r.status))+' · '+job(r.id+'-'+r.status).title}</p>:<>
  <button className="primary" disabled={r.kind==='hire'&&(r.target==null||occupied(s,r.target))} onClick={()=>decide(s,r,'승인')}>{r.kind==='hire'?'입사 제안 승인':'승인'}</button>
  {r.kind==='sale'&&r.amount===2160&&<button onClick={()=>decide(s,r,'재협상')}>재협상</button>}
  <button onClick={()=>decide(s,r,'반려')}>반려</button></>}
 </article>;
 const jobs=o.jobs.filter(j=>!j.done);
 const balance=o.ledger.reduce((a,b)=>a+b.amount,10000);
 let body;
 switch(tab){
 case 'hr':return <Personnel sim={s} open={open} onSelect={onSelect}/>;
 case 'brief':
 body=<>
 <div className="brief-head"><small>DAY {String(s.day).padStart(2,'0')}　·　{businessTime(s.time)}</small>
 <h2>{pending.length?'결재 대기 '+pending.length+'건':s.mode==='idle'?'근무 시작 전':'오늘의 업무'}</h2>
 <button onClick={()=>open('finance')}>보유 자금　<strong>{money(balance)}</strong>　›</button></div>
 <div className="quick-links">
 {[[jobs.length,'진행 업무','manage'],[o.minutes.length,'회의록','minutes'],[s.employees.filter(e=>e.visible).length,'근무 인원','people']].map(([n,name,id])=><button key={id} onClick={()=>open(id)}><strong>{n}</strong>{name}</button>)}
 </div>
 {pending.length>0&&<article className="focus"><small>{DEPTS[pending[0].dept].name} · 최근 요청</small><h2>{pending[0].title}</h2><button className="primary" onClick={()=>open('approval')}>결재 검토　→</button></article>}
 <div className="brief-title"><h3>오늘 일정</h3><button onClick={()=>open('calendar')}>전체 보기 ›</button></div>
 {active.length?active.slice(0,3).map(row):<p>{s.mode==='idle'?'출근하면 면접과 회의 일정이 표시됩니다.':'남은 일정이 없습니다.'}</p>}
 <div className="brief-title"><h3>사무실</h3><button onClick={()=>open('facilities')}>엘리베이터 · 활동 기록 ›</button></div>
 {s.logs.slice(0,2).map((l,i)=><p key={i}>{businessTime(l.time)}　{l.message}</p>)}
 {!s.logs.length&&<button className="desk-row" onClick={()=>open('overview')}>회사 현황 <small>등록 직원 {s.employees.length}명 ›</small></button>}
 </>;break;
 case 'hiring':body=<button onClick={()=>open('hr')}>인사관리 · 충원 신청 및 입사 현황 ›</button>;break;
 case 'calendar':body=<>{agenda.map(row)}<button onClick={()=>open('events')}>배송 · 운영 일정</button></>;break;
 case 'sales':case 'approval':{
 const list=o.requests.filter(r=>tab==='approval'||r.kind==='sale');
 body=<>{tab==='sales'&&s.clientMeetings.map(m=><article key={m.id}><strong>{m.company} · {businessTime(m.at)}</strong><p>{m.purpose} · {m.status}</p><p>{m.members.map(id=>s.employees.find(e=>e.id===id)?.name).join(' · ')}</p><button onClick={()=>open('minutes')}>상담 기록</button></article>)}
 {!list.length&&<p>아직 접수된 안건이 없습니다.</p>}{list.filter(r=>!r.status).map(request)}{list.some(r=>r.status)&&<h3>처리 내역</h3>}{list.filter(r=>r.status).map(request)}</>;break}
 case 'mail':body=<>{!o.mail.length&&<p>새로운 보고가 없습니다.</p>}{o.mail.map((m,i)=><article key={o.mail.length-i}><small>{!m.read?'● 새 메일　':''}DAY {m.day} · {businessTime(m.time)}</small><h2>{m.title}</h2><p style={{whiteSpace:"pre-line"}}>{m.body}</p>{m.reportId&&<Report data={job(m.reportId)?.report}/>}{!m.read&&<button onClick={()=>m.read=true}>읽음 표시</button>}{m.tab!=='mail'&&<button onClick={()=>{m.read=true;open(m.tab)}}>{menus[m.tab]} 열기 ›</button>}</article>)}{s.internalMail?.map((m,i)=><article key={'internal'+i}><strong>{m.subject}</strong><p>{m.body}</p></article>)}</>;break;
 case 'finance':body=<><article className="focus"><small>현재 보유 자금</small><h2>{money(balance)}</h2><p>시작 자금 1억 원 · 누적 손익 {money(balance-10000)}</p></article><p>일일 인건비 {money(payroll(s))} · 연봉 기준 250일 분할, 지원 인력은 하루 12만 원. 운영비는 하루 80만 원입니다. 계약 매출은 납품 시 반영됩니다.</p>{[...o.ledger].reverse().map((l,i)=><div key={i} className="desk-row">D{l.day}　{l.title}<small>{money(l.amount)}</small></div>)}</>;break;
 case 'minutes':body=<>{!o.minutes.length&&<p>회의가 끝나면 회의록이 도착합니다.</p>}{o.minutes.map(m=><article key={m.id}><small>DAY {m.day} · {businessTime(m.at)} – {businessTime(m.end)}</small><h2>{m.title}</h2><p>{m.people}</p>{m.notes.map((n,i)=><p key={i}>{n}</p>)}<Report data={job(m.id)?.report}/><button disabled={!!job(m.id)} onClick={()=>delegate(s,m.id,m.title+' 후속 보고',m.dept)}>{DEPTS[m.dept].name} · {job(m.id)?status(job(m.id)):'후속 보고 요청'}</button></article>)}</>;break;
 case 'manage':body=<>{jobs.map(j=><p key={j.id}>{status(j)} · {j.title}</p>)}{s.employees.filter(e=>e.role==='팀장').map(e=>{
 const id='call-'+s.day+'-'+e.id;
 return <article key={id}><strong>{DEPTS[e.dept].name} · {e.name}</strong><p>{e.state}</p><button disabled={s.mode!=='working'||!!job(id)} onClick={()=>delegate(s,id,'대표실 면담',e.dept,'call')}>{job(id)?'면담 '+status(job(id)):'대표실 호출'}</button><button disabled={!e.visible} onClick={()=>onSelect(e.id)}>따라가기</button></article>})}</>;break;
 case 'projects':{
  const activeProjects=s.projects.filter(p=>p.stage<p.teams.length);
  body=activeProjects.length>0&&<div className="priority-picker">
   <p>우선 프로젝트 한 건의 작업 속도가 25% 증가합니다.</p>
   <div className="priority-options" role="group" aria-label="우선 프로젝트">
    {activeProjects.map(p=><button key={p.id} aria-pressed={o.priority===p.id}
     onClick={()=>o.priority=o.priority===p.id?null:p.id}>{o.priority===p.id?'✓ ':''}{p.name}</button>)}
   </div>
  </div>;
  break;
 }
 default:return null;
 }
 return <div className="executive">{tab!=='brief'&&<h2>{menus[tab]}</h2>}{body}</div>
}
