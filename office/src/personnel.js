import {DEPTS,DEPARTMENT_LAYOUT} from './departments.js';

export const grades=['사원','주임','대리','과장','차장','부장','이사'];
export const grade=e=>e.grade??(e.role==='팀장'?4:e.seat===5?0:e.seat%3);
export const salary=e=>e.salary??[3200,3600,4200,4900,5800,6800,8000][grade(e)];
export const payroll=s=>Math.round(s.employees.reduce((total,e)=>total+(e.dept>=0?salary(e)/250:12),0));
export const cash=o=>o.ledger.reduce((n,l)=>n+l.amount,10000);
export const occupied=(s,dept)=>s.employees.some(e=>e.dept===dept&&e.newHire)||s.office?.requests.some(r=>r.kind==='hire'&&r.target===dept&&r.status==='승인');
export const expectation=e=>Math.ceil(salary(e)*(1.04+(e.id%4)*.01)/10)*10;
export function personnelAction(s,e,type,value){
 const o=s.office;
 if(!o||!s.employees.includes(e)||e.dept<0||s.mode!=='working')return '출근 후 처리할 수 있습니다.';
 if(e[type+'Day']===s.day)return '오늘 이미 처리한 항목입니다.';
 const before=salary(e);
 let title;
 if(type==='promote'){
  if(grade(e)>=grades.length-1)return '최고 직급입니다.';
  e.grade=grade(e)+1;
  e.salary=Math.ceil(before*1.08/10)*10;
  title=grades[e.grade]+' 승진 · 연봉 '+before+' → '+e.salary+'만 원';
 }else if(type==='raise'){
  if(!Number.isSafeInteger(value)||value<=before||value>before*1.3)return '현재 연봉 초과, 30% 인상 이내로 제안하세요.';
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
 o.mail.unshift({day:s.day,time:s.time,title:e.name+' · 인사 처리 완료',body:title,tab:'hr'});
 return title;
}
export function onboard(s,appearanceFor){
 for(const r of s.office.requests){
  if(!r.ready||r.joined||!DEPTS[r.target]||s.employees.some(e=>e.newHire&&e.dept===r.target))continue;
  const dept=r.target,bay=DEPARTMENT_LAYOUT[dept],id=5000+dept;
  const e={id,name:r.candidate,dept,seat:5,role:'팀원',newHire:true,joined:s.day,grade:0,salary:r.salary??3200,
   home:[bay.x,-2.65+bay.zOffset],homeFloor:bay.floor,facing:bay.zOffset?Math.PI/2:0,appearance:appearanceFor(id),energy:100,mood:'좋음',personality:'집중형',
   state:'출근 대기',pos:[0,0],floor:0,path:[],visible:false,history:[{day:s.day,title:DEPTS[dept].name+' 입사'}]};
  s.employees.push(e);
  r.joined=s.day;
  s.office.mail.unshift({day:s.day,time:s.time,title:e.name+' 입사',body:DEPTS[dept].name+' 배치 완료',tab:'hr'});
 }
}

export function scheduleRecruitment(s){
 const dept=s.office.recruit;
 if(!Number.isInteger(dept)||!DEPTS[dept])return;
 delete s.office.recruit;
 if(occupied(s,dept))return;
 Object.assign(s.interviews[0],{dept,name:['윤지후','김채원','정현우','강유진','박준서','이하린','송지원','오민재'][dept]??'조현우',
 experience:DEPTS[dept].name+' 관련 실무 2년',skills:DEPTS[dept].tasks.slice(0,2).map(t=>t.replace(/ 중$/,'')).join(' · ')});
}
