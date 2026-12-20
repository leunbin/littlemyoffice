import {TEAM_SEATS} from './layout.js';
import {DEPTS,DEPARTMENT_LAYOUT} from './departments.js';

export const grades=['사원','주임','대리','과장','차장','부장','이사'];
export const grade=e=>e.grade??(e.role==='팀장'?4:e.seat===5?0:e.seat%3);
export const salary=e=>e.salary??[3200,3600,4200,4900,5800,6800,8000][grade(e)];
export const payroll=s=>Math.round(s.employees.reduce((total,e)=>total+(e.dept>=0?salary(e)/250:12),0));
export const cash=o=>o.ledger.reduce((n,l)=>n+l.amount,10000);
export function vacancy(s,dept){
 const used=new Set(s.employees.filter(e=>e.dept===dept).map(e=>e.seat));
 return TEAM_SEATS.findIndex((_,i)=>!used.has(i));
}
export function assignDesk(e,seat){
 const {x,zOffset,floor}=DEPARTMENT_LAYOUT[e.dept],spec=TEAM_SEATS[seat];
 Object.assign(e,{seat,home:[x+spec.offset[0],zOffset+spec.offset[1]],homeFloor:floor,facing:spec.facing});
}
export const occupied=(s,dept)=>vacancy(s,dept)<0||s.office?.requests.some(r=>r.kind==='hire'&&r.target===dept&&!r.joined&&r.status==='승인');
export const expectation=e=>Math.ceil(salary(e)*(1.04+(e.id%4)*.01)/10)*10;
export function personnelAction(s,e,type,value){
 const o=s.office;
 if(!o||!s.employees.includes(e)||e.dept<0||s.mode!=='working')return '출근 후 처리할 수 있습니다.';
 if(e[type+'Day']===s.day)return '오늘 이미 처리한 항목입니다.';
 if(e.fireDay)return '해고가 확정된 직원입니다.';
 const before=salary(e);
 function summon(title){
  const id='visit-'+s.day+'-'+e.id;
  const pending=o.jobs.find(j=>j.target===e.id&&!j.done&&j.kind==='call');
  if(pending)pending.title=title;
  else o.jobs.unshift({id,title,dept:e.dept,target:e.id,kind:'call',day:s.day,remaining:32});
 }
 let title;
 if(type==='fire'){
  const team=s.employees.filter(p=>p.dept===e.dept&&!p.fireDay);
  if(team.length<=3)return '부서 운영에 필요한 최소 인원은 3명입니다.';
  title='해고 확정 · DAY '+(s.day+1)+'부터 근무 명단과 인건비에서 제외';
 }else if(type==='call'){
  summon('대표실 면담');
  return '대표실 호출 접수 · 업무 종료 후 이동합니다.';
 }else if(type==='promote'){
  if(grade(e)>=grades.length-1)return '최고 직급입니다.';
  e.grade=grade(e)+1;
  e.salary=Math.ceil(before*1.08/10)*10;
  title=grades[e.grade]+' 승진 · 연봉 '+before+' → '+e.salary+'만 원';
 }else if(type==='raise'){
  if(!Number.isSafeInteger(value)||value<=before||value>before*1.3)return '현재 연봉 초과, 30% 인상 이내로 제안하세요.';
  summon('연봉 협상 · 제안 '+value+'만 원');
  if(value<expectation(e))return e.name+'님의 역제안은 '+expectation(e)+'만 원입니다. 금액을 조정해 다시 제안하세요.';
  e.salary=value;
  title='연봉 협상 합의 · '+before+' → '+value+'만 원';
 }else if(type==='bonus'){
  if(!Number.isSafeInteger(value)||value<1||value>1000||value>cash(o))return '잔액 내에서 1~1,000만 원을 입력하세요.';
  o.ledger.push({day:s.day,title:e.name+' 성과급',amount:-value});
  e.energy=Math.min(100,e.energy+20);
  title='성과급 '+value+'만 원 지급';
 }else return '지원하지 않는 항목입니다.';
 e[type+'Day']=s.day;
 (e.history??=[]).unshift({day:s.day,title});
 o.mail.unshift({day:s.day,time:s.time,title:e.name+' · 인사 처리 완료',body:DEPTS[e.dept].name+' · '+e.name+' '+grades[grade(e)]+' ('+e.role+')\n'+title+'\n'+(type==='bonus'?'지급 후 잔액 '+cash(o)+'만 원':'기준 연봉 '+before+'만 원')+(type==='raise'?' · 대표실 면담 접수':''),tab:'hr'});
 return title;
}
export function onboard(s,appearanceFor){
 for(const e of s.employees.filter(p=>p.fireDay)){
  (s.office.departed??=[]).push(e.id);
  s.employees=s.employees.filter(p=>p!==e);
  for(const j of s.office.jobs)if(j.target===e.id)j.done=true;
  const team=s.employees.filter(p=>p.dept===e.dept&&!p.fireDay);
  if(e.role==='팀장'){team[0].role='팀장';assignDesk(team[0],4);}
  s.office.mail.unshift({day:s.day,time:s.time,title:e.name+' · 해고 처리 완료',body:DEPTS[e.dept].name+' 잔여 '+team.length+'명 · 담당 팀장 '+team.find(p=>p.role==='팀장').name+' · 급여 명단 제외',tab:'hr'});
 }
 for(const r of s.office.requests){
  if(!r.ready||r.joined||!DEPTS[r.target]||vacancy(s,r.target)<0)continue;
  const dept=r.target;
  let id=5000+dept;
  while(s.employees.some(e=>e.id===id)||s.office.departed?.includes(id))id+=100;
  const e={id,name:r.candidate,dept,role:'팀원',newHire:true,joined:s.day,grade:0,salary:r.salary??3200,
   appearance:appearanceFor(id),energy:100,mood:'좋음',personality:'집중형',
   state:'출근 대기',pos:[0,0],floor:0,path:[],visible:false,history:[{day:s.day,title:DEPTS[dept].name+' 입사'}]};
  assignDesk(e,vacancy(s,dept));
  s.employees.push(e);
  r.joined=s.day;
  s.office.mail.unshift({day:s.day,time:s.time,title:e.name+' 입사',body:DEPTS[dept].name+' '+(e.seat+1)+'번 책상 배치 완료',tab:'hr'});
 }
}

export function scheduleRecruitment(s){
 const dept=s.office.recruit;
 if(!Number.isInteger(dept)||!DEPTS[dept])return;
 delete s.office.recruit;
 if(occupied(s,dept))return;
 Object.assign(s.interviews[0],{dept,name:['윤지후','김채원','정현우','강유진','박준서','이하린','송지원','오민재','조현우','이지후','남예진','성지훈'].slice(dept).find(name=>!s.employees.some(e=>e.name===name))??'한지우',
 experience:DEPTS[dept].name+' 관련 실무 2년',skills:DEPTS[dept].tasks.slice(0,2).map(t=>t.replace(/ 중$/,'')).join(' · ')});
}
