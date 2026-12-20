import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation,startDay,endDay,tick,makeSchedule,getMeetingMembers,DEPTS,DEPT_FLOORS,PROJECT_TEMPLATES,saveSimulation,loadSimulation} from './simulation.js';
import {meetingSeatsForFloor,meetingRoomForFloor,pantrySpotsForFloor,PANTRY_ROOM,TEAM_SEATS,teamBaysForFloor,ROOMS,ROOM_SEATS,LOBBY,CEO_RECEIPT_SPOT,planRoute} from './layout.js';
test('one meeting per team and enough leadership sessions for every lead',()=>{
 for(let i=0;i<100;i++){
  const schedule=makeSchedule(),teams=schedule.filter(m=>m.kind==='team'),leadership=schedule.filter(m=>m.kind==='leadership');
  assert.equal(teams.length,DEPTS.length);
  assert.equal(new Set(teams.map(m=>m.dept)).size,DEPTS.length);
  assert.deepEqual(leadership.flatMap(m=>m.departments),DEPTS.map((_,i)=>i));
  assert.ok(leadership.every(m=>m.round>teams.at(-1).round));
  for(const round of new Set(schedule.map(m=>m.round))){
   const ms=schedule.filter(m=>m.round===round);
   assert.ok(ms.length<=2);
   assert.equal(new Set(ms.map(m=>m.floor)).size,ms.length);
  }
 }
});
test('all shifts arrive, teams and leadership meet, then everyone leaves',()=>{const s=createSimulation(()=>0.4);assert.equal(s.employees.length,62);startDay(s);const arrived=new Set();const done=new Set();for(let i=0;i<30000;i++){tick(s,0.1);for(const e of s.employees)if(e.visible)arrived.add(e.id);assert.ok(s.schedule.filter(m=>['gathering','active'].includes(m.status)).length<=2);for(const m of s.schedule){if(m.status==='active'&&!['gathering','eating'].includes(s.lunch?.status)){const members=getMeetingMembers(s,m);assert.equal(members.length,m.kind==='leadership'?m.departments.length+1:DEPTS[m.dept].names.length);assert.ok(members.every(e=>e.visible&&e.state==='회의 중'));if(m.kind==='leadership'){assert.equal(members.filter(e=>e.role==='팀장').length,m.departments.length);assert.equal(members.filter(e=>e.role==='대표').length,1);assert.ok(s.schedule.filter(x=>x.kind==='team').every(x=>x.status==='done'));assert.equal(new Set(members.map(e=>e.meetingSeat)).size,members.length);}}if(m.status==='done')done.add(m.id);}if(done.size===s.schedule.length)break;}assert.equal(arrived.size,s.employees.length);assert.equal(done.size,s.schedule.length);endDay(s);for(let i=0;i<1000&&s.mode!=='idle';i++)tick(s,0.1);assert.equal(s.mode,'idle');assert.ok(s.employees.every(e=>!e.visible));startDay(s);assert.ok(s.time<0);assert.equal(s.schedule.length,done.size);assert.ok(s.schedule.every(m=>m.status==='waiting'));});
test('immediate departure cancels pending arrivals and meetings',()=>{const s=createSimulation();startDay(s);tick(s,1);endDay(s);for(let i=0;i<1000;i++)tick(s,0.1);assert.equal(s.mode,'idle');assert.ok(s.employees.every(e=>!e.visible));assert.ok(s.schedule.every(m=>m.status==='cancelled'));});
test('one lead per team, fixed desk positions and unique staff identities',()=>{
 const s=createSimulation();
 for(const [dept,d] of DEPTS.entries()){
  const team=s.employees.filter(e=>e.dept===dept);
  assert.equal(team.filter(e=>e.role==='팀장').length,1);
  assert.equal(team.length,d.names.length);
  const lead=team.find(e=>e.role==='팀장');
  assert.ok(teamBaysForFloor(DEPT_FLOORS[dept]).some(b=>b.x===lead.home[0]));
  for(const e of team){
   const spec=TEAM_SEATS[e.seat];
   assert.equal(e.homeFloor,DEPT_FLOORS[dept]);
   assert.deepEqual(e.home,[lead.home[0]+spec.offset[0],spec.offset[1]]);
   assert.equal(e.facing,spec.facing);
  }
 }
 assert.equal(s.employees.filter(e=>e.role==='대표').length,1);
 assert.equal(new Set(s.employees.map(e=>e.id)).size,s.employees.length);
 assert.equal(new Set(s.employees.map(e=>JSON.stringify(e.appearance))).size,s.employees.length);
});
test('routes between desks, meeting rooms and pantries pass through the floor doors',()=>{
 const s=createSimulation();
 for(const floor of [0,1,4,2]){
  const rooms=(floor===2?[0]:[0,1]).map(i=>meetingRoomForFloor(floor,i));
  for(const e of s.employees.filter(p=>p.dept>=0&&p.homeFloor===floor)){
   function check(to,z,x){
    let a=e.home,passed=false;
    for(const b of planRoute(e.home,to,floor)){
     if(a[1]<z&&b[1]>=z){
      const cross=a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]);
      assert.ok(Math.abs(cross-x)<.01,'door '+floor+' at '+cross+' expected '+x);
      passed=true;
     }
     a=b;
    }
    assert.ok(passed);
   }
   rooms.forEach((r,i)=>meetingSeatsForFloor(floor,i).forEach(to=>check(to,r.door[1],r.door[0])));
   for(const to of pantrySpotsForFloor(floor))check(to,floor===0?3.5:PANTRY_ROOM.front,floor===0?6.6:PANTRY_ROOM.doorX);
  }
 }
});
test('meetings occur once per attendance while work and pantry routines continue',()=>{let seed=19;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};const s=createSimulation(random);startDay(s);const original=s.schedule;let pantry=false;const starts=new Map();for(let i=0;i<20000;i++){const before=s.schedule.map(m=>m.status);tick(s,0.1);assert.ok(s.schedule.filter(m=>['gathering','active'].includes(m.status)).length<=2);s.schedule.forEach((m,j)=>{if(m.status==='active'&&before[j]!=='active')starts.set(m.id,(starts.get(m.id)||0)+1);});if(s.employees.some(e=>e.state==='커피 마시는 중'))pantry=true;}assert.equal(s.schedule,original);assert.ok(s.schedule.every(m=>m.status==='done'));assert.equal(starts.size,s.schedule.length);assert.ok([...starts.values()].every(n=>n===1));assert.ok(pantry);endDay(s);for(let i=0;i<1000&&s.mode!=='idle';i++)tick(s,0.1);assert.equal(s.mode,'idle');});
test('departure during leadership meeting cancels it and sends every participant home',()=>{const s=createSimulation(()=>0.4);startDay(s);for(let i=0;i<30000&&s.schedule.at(-1).status!=='active';i++)tick(s,0.1);assert.equal(s.schedule.at(-1).status,'active');endDay(s);assert.equal(s.schedule.at(-1).status,'cancelled');for(let i=0;i<1000&&s.mode!=='idle';i++)tick(s,0.1);assert.equal(s.mode,'idle');assert.ok(s.employees.every(e=>!e.visible));});

test('daily interviews escort visitors and include the three required interviewers',()=>{
 for(const random of [()=>0,()=>0.4,()=>0.99]){const s=createSimulation(random);startDay(s);assert.ok(s.interviews.length>=1&&s.interviews.length<=3);let escorted=false,active=false;for(let i=0;i<40000;i++){tick(s,0.1);for(const m of s.interviews){if(m.status==='면접 준비')escorted=true;if(m.status==='면접 중'){active=true;const members=m.members.map(id=>s.employees.find(e=>e.id===id));assert.equal(members.length,3);assert.ok(members.some(e=>e.role==='대표'));assert.ok(members.some(e=>e.dept===1&&e.role==='팀장'));assert.ok(members.some(e=>e.dept===m.dept&&e.role==='팀장'));assert.ok(members.every(e=>e.floor===0&&e.state==='면접 중'));assert.ok(!s.schedule.some(x=>x.floor===0&&x.room===0&&['active','gathering'].includes(x.status)));}}if(s.interviews.every(m=>m.status==='완료'))break;}assert.ok(escorted);assert.ok(active);assert.ok(s.interviews.every(m=>m.status==='완료'));assert.ok(s.visitors.filter(v=>v.role==='지원자').every(v=>!v.visible));}
});
test('departure cancels interviews and evacuates visitors',()=>{const s=createSimulation(()=>0.99);startDay(s);for(let i=0;i<1800;i++)tick(s,0.1);endDay(s);for(let i=0;i<3000&&s.mode!=='idle';i++)tick(s,0.1);assert.equal(s.mode,'idle');assert.ok(s.visitors.every(v=>!v.visible));assert.ok(s.interviews.every(m=>['완료','취소'].includes(m.status)));});
test('projects hand off and events finish',()=>{const s=createSimulation(()=>0.4);startDay(s);for(let i=0;i<30000;i++)tick(s,0.1);assert.ok(s.projects.every(p=>p.stage===p.teams.length));assert.ok(s.events.every(e=>e.status==='완료'));});

test('support deliveries stamp, hand out every parcel, refill three floors and deliver receipt',()=>{
 for(const random of [()=>0,()=>0.4,()=>0.99]){
  const s=createSimulation(random);startDay(s);
  let sawDeskReceipt=false;
  for(let i=0;i<40000&&!s.deliveries.every(d=>d.status==='완료');i++){
   tick(s,.1);
   for(const e of s.employees)if(e.dept===7&&e.carrying==='영수증'){
    const receiver=s.employees.find(p=>p.id===s.deliveries[1].receiptRecipient);
    assert.equal(receiver.dept,2);
    const target=e.liftRequest?.target??e.elevatorRide?.target??e.path.at(-1)?.slice(0,2)??e.pos;
    assert.deepEqual(target,[receiver.home[0]+.6,receiver.home[1]]);
    if(!e.path.length&&!e.elevatorRide)assert.equal(e.floor,receiver.homeFloor);
   }
   const desk=s.employees.find(e=>e.stationary);
   if(s.deliveries.some(d=>d.id===desk.assignment)){
    assert.deepEqual(desk.pos,LOBBY.staff);assert.equal(desk.path.length,0);
   }
   for(const d of s.deliveries)if(d.receivedCount>0){
    sawDeskReceipt=true;const driver=s.visitors.find(v=>v.id===d.driver);
    assert.ok(['퇴장 중','퇴장 완료'].includes(driver.state));assert.equal(driver.carrying,null);
    if(d.status==='배달 중')assert.equal(d.receivedCount,d.packages.filter(p=>p.status==='대기').length);
    else assert.ok(['경영지원팀 호출 중','물품 인수 중'].includes(d.status));
   }
  }
  assert.ok(sawDeskReceipt);
  for(const d of s.deliveries){assert.equal(d.status,'완료');assert.ok(d.stampedAt<=d.notifiedAt);assert.equal(d.members.length,d.kind==='parcel'?2:4);}
  const [parcel,supplies]=s.deliveries;assert.ok(parcel.count>=4&&parcel.count<=5);assert.equal(parcel.packages.length,parcel.count);assert.equal(new Set(parcel.packages.map(p=>p.recipient)).size,parcel.count);assert.ok(parcel.packages.every(p=>p.status==='완료'));assert.equal(Object.keys(supplies.arrivals).length,4);
 }
});

test('each new workday selects two fresh projects and saved days keep their progress',()=>{
 assert.equal(PROJECT_TEMPLATES.length,6);
 const s=createSimulation(()=>.4);startDay(s);
 const first=s.projects.map(p=>p.id);assert.equal(new Set(first).size,2);
 s.projects[0].stage=1;s.projects[0].progress=23;s.projects[0].history.push({day:1,time:1,from:4,to:5});
 let value;const storage={setItem:(key,data)=>{value=data;},getItem:()=>value};
 saveSimulation(s,storage);const restored=loadSimulation(storage);assert.deepEqual(restored.projects,s.projects);
 endDay(s);for(let i=0;i<3000&&s.mode!=='idle';i++)tick(s,.1);assert.equal(s.mode,'idle');startDay(s);
 assert.equal(s.projects.length,2);assert.equal(new Set(s.projects.map(p=>p.id)).size,2);
 assert.ok(s.projects.every(p=>!first.includes(p.id)&&p.stage===0&&p.progress===0&&p.history.length===0));
 assert.ok(PROJECT_TEMPLATES.every(p=>!('progress' in p)&&!('history' in p)));
});

test('parcels go to home desks without interrupting busy recipients',()=>{
 const s=createSimulation(()=>.4);startDay(s);s.schedule=[];s.interviews=[];s.clientMeetings=[];s.events=[];s.projects=[];
 for(const e of s.employees){e.visible=true;e.floor=e.homeFloor;e.pos=[...e.home];e.path=[];e.state='업무 중';e.assignment='busy';}
 const workers=s.employees.filter(e=>e.dept===7&&e.role==='팀원').slice(0,2);
 const recipients=s.employees.filter(e=>e.dept===3).slice(0,2);
 const d=s.deliveries[0];d.status='배달 중';d.members=workers.map(e=>e.id);d.packages=recipients.map((r,i)=>({recipient:r.id,worker:workers[i].id,status:'대기'}));s.deliveries=[d];
 recipients.forEach(e=>{e.floor=0;e.pos=[...LOBBY.welcome];e.state='회의 중';});
 workers.forEach(e=>e.assignment=d.id);
 for(let i=0;i<3000&&d.status!=='완료';i++){
  tick(s,.1);
  for(const r of recipients){assert.equal(r.assignment,'busy');assert.equal(r.state,'회의 중');assert.deepEqual(r.pos,LOBBY.welcome);}
  for(const pack of d.packages)if(pack.status==='이동 중'){
   const worker=workers.find(e=>e.id===pack.worker),recipient=recipients.find(e=>e.id===pack.recipient);
   assert.deepEqual(worker.liftRequest?.target??worker.elevatorRide?.target??worker.path.at(-1)?.slice(0,2)??worker.pos,[recipient.home[0]+.6,recipient.home[1]]);
  }
 }
 assert.equal(d.status,'완료');assert.ok(d.packages.every(p=>p.deliveredAt!=null));
});


test('restored leaders face their staff even when saved with the old direction',()=>{
 const original=createSimulation();
 original.employees.filter(e=>e.role==='\uD300\uC7A5').forEach(e=>{e.facing=Math.PI;});
 let data;
 const storage={setItem(key,value){data=value;},getItem(){return data;}};
 saveSimulation(original,storage);
 const restored=loadSimulation(storage);
 assert.ok(restored);
 for(const leader of restored.employees.filter(e=>e.role==='\uD300\uC7A5')){
  const staff=restored.employees.filter(e=>e.dept===leader.dept&&e.role==='\uD300\uC6D0');
  assert.equal(leader.facing,0);
  assert.ok(staff.every(e=>e.home[1]>leader.home[1]));
 }
});


test('desk routes clear enlarged desktops and department walls',()=>{
 const s=createSimulation();
 for(let floor=0;floor<3;floor++){
  const team=s.employees.filter(e=>e.homeFloor===floor&&e.dept>=0&&e.dept<8);
  const centers=[...new Set(team.map(e=>s.employees.find(l=>l.dept===e.dept&&l.role==='\uD300\uC7A5').home[0]))].sort((a,b)=>a-b);
  const walls=centers.slice(1).map((c,i)=>(c+centers[i])/2);
  for(const employee of team){
   let a=employee.home;
   for(const b of planRoute(a,[8,0],floor)){
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.05);
    for(let i=0;i<=steps;i++){
     const t=steps?i/steps:0,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
     for(const desk of team){
      const dz=desk.home[1]+Math.cos(desk.facing)*1.05;
      const halfWidth=(desk.role==='\uD300\uC7A5'?1.9:1.5)*.75;
      assert.ok(!(Math.abs(x-desk.home[0])<halfWidth+.12&&Math.abs(z-dz)<1.02),'route intersects desktop');
     }
     for(const wall of walls)assert.ok(!(Math.abs(x-wall)<.29&&z>-12.5&&z<-2.6),'route intersects partition');
    }
    a=b;
   }
  }
 }
});

test('basement cafeteria serves every employee at 12:30 and restores their work',()=>{
 const s=createSimulation(()=>.4);startDay(s);
 assert.equal(s.employees.filter(e=>e.role==='식당 아주머니').length,4);
 assert.equal(s.employees.filter(e=>e.role==='영양사').length,1);
 while(s.time<600&&s.lunch?.status!=='eating')tick(s,.1);
 assert.equal(s.lunch.status,'eating');
 assert.ok(s.lunch.started>=420);
 assert.ok(s.employees.some(e=>e.floor===3&&e.lunchStep==='seated'));
 const storage={setItem(k,v){this.value=v;},getItem(){return this.value;}};
 saveSimulation(s,storage);const restored=loadSimulation(storage);assert.equal(restored.employees.length,s.employees.length);
 while(restored.time<780&&restored.lunch.status!=='done')tick(restored,.1);
 assert.ok(restored.employees.filter(e=>!e.cafeteria&&!e.cafe).every(e=>e.mealStartedAt>=420&&e.mealFinishedAt>=e.mealStartedAt+10));
 assert.equal(restored.lunch.status,'done');
 assert.ok(restored.employees.every(e=>e.assignment!=='lunch'));
});

test('morning arrivals and post-lunch client appointment',()=>{
 for(const dt of [.1,.4]){
  const s=createSimulation(()=>.4);
  startDay(s);
  while(s.time<0)tick(s,dt);
  for(const e of s.employees.filter(e=>!e.cafe)){
   assert.ok(e.visible&&!e.state.startsWith('출근'),e.name+' '+e.state);
   if(!e.cafeteria)assert.equal(e.floor,e.homeFloor);
  }
  const client=s.clientMeetings[0];
  assert.equal(client.at,600);
  while(s.time<1000&&client.status!=='완료'){
   tick(s,dt);
   if(s.lunch?.status!=='done')assert.equal(client.visitors.length,0);
  }
  assert.equal(client.status,'완료');
  assert.ok(client.finishedAt>client.started&&client.started>=s.lunch.ended);
  assert.ok(s.schedule.some(m=>m.notes?.length));
 }
});

test('executive decisions create employee work, revised contracts and a single payment',async()=>{
 const {decide,delegate}=await import('./simulation.js');
 const s=createSimulation(()=>.4);
 startDay(s);
 const until=fn=>{for(let i=0;i<10000&&!fn();i++)tick(s,.2);assert.ok(fn())};
 until(()=>s.office.requests.length);
 decide(s,s.office.requests[0],'승인');
 delegate(s,'check-call','대표실 면담',2,'call');
 until(()=>s.office.requests.some(r=>r.kind==='sale'));
 assert.ok(s.office.jobs.find(j=>j.id==='check-call').done);
 assert.ok(s.deliveries.some(d=>d.id.startsWith('order-')));
 const sale=s.office.requests.find(r=>r.kind==='sale');
 decide(s,sale,'재협상');
 until(()=>s.office.requests.some(r=>r.amount===2280));
 const revised=s.office.requests.find(r=>r.amount===2280);
 decide(s,revised,'승인');
 decide(s,revised,'승인');
 until(()=>s.office.jobs.some(j=>j.project));
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}};
 saveSimulation(s,storage);
 const saved=loadSimulation(storage);
 assert.equal(saved.office.jobs.filter(j=>j.project).length,1);
 const p=saved.projects.find(p=>p.id===saved.office.jobs.find(j=>j.project).project.id);
 p.stage=p.teams.length;
 tick(saved,.2);tick(saved,.2);
 assert.equal(saved.office.ledger.filter(l=>l.amount===2280).length,1);
});

test('targeted interview, onboarding, pay, promotion and bonus survive reload',async()=>{
 const {executiveOffice,decide}=await import('./simulation.js');
 const {personnelAction,grade,salary,expectation,cash,occupied}=await import('./personnel.js');
 const s=createSimulation(()=>.4);
 executiveOffice(s).recruit=4;
 startDay(s);
 assert.equal(s.interviews[0].dept,4);
 const until=fn=>{for(let i=0;i<8000&&!fn();i++)tick(s,.2);assert.ok(fn())};
 until(()=>s.office.requests.some(r=>r.target===4));
 const r=s.office.requests.find(r=>r.target===4);
 decide(s,r,'승인');
 assert.ok(occupied(s,4));
 until(()=>r.ready);
 endDay(s);until(()=>s.mode==='idle');startDay(s);
 const e=s.employees.find(e=>e.newHire);
 assert.equal(e.name,r.candidate);
 until(()=>s.time>=0);
 assert.ok(e.visible);
 personnelAction(s,e,'promote');
 assert.equal(grade(e),1);
 const base=salary(e);
 personnelAction(s,e,'raise',base+1);
 assert.equal(salary(e),base);
 const target=expectation(e);
 personnelAction(s,e,'raise',target);
 assert.equal(salary(e),target);
 const prior=cash(s.office);
 personnelAction(s,e,'bonus',100);personnelAction(s,e,'bonus',100);
 assert.equal(cash(s.office),prior-100);
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}};
 saveSimulation(s,storage);
 const saved=loadSimulation(storage);
 assert.equal(saved.employees.find(x=>x.newHire).salary,target);
 assert.equal(saved.employees.length,s.employees.length);
 until(()=>s.schedule.find(m=>m.dept===4).status==='done');
});

test('executive visit, two clients, dismissal and reload',async()=>{
 const {personnelAction,expectation}=await import('./personnel.js');
 const s=createSimulation(()=>.61);
 startDay(s);
 const e=s.employees.find(p=>p.dept===0&&p.role==='팀원');
 const boss=s.employees.find(p=>p.role==='대표');
 personnelAction(s,e,'raise',expectation(e));
 assert.equal(new Set(s.clientMeetings.map(m=>m.company)).size,2);
 let seated=false;
 while(s.time<1150){
  tick(s,.25);
  if(e.state==='대표실 면담 중'){
   assert.equal(e.floor,2);
   assert.ok(Math.hypot(e.pos[0]-11.3,e.pos[1]-7.3)<.01);
   assert.equal(boss.assignment,e.assignment);
   seated=true;
  }
 }
 assert.ok(seated);
 assert.deepEqual(s.clientMeetings.map(m=>m.status),['완료','완료']);
 assert.ok(s.office.mail.some(m=>m.body.includes('참석 · ')));
 personnelAction(s,e,'fire');
 endDay(s);
 for(let i=0;i<3000&&s.mode!=='idle';i++)tick(s,.25);
 startDay(s);
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}};
 saveSimulation(s,storage);
 assert.ok(!loadSimulation(storage).employees.some(p=>p.id===e.id));
});

test('engineering floor and archived follow-up report',async()=>{
 const {delegate}=await import('./simulation.js');
 const {floorLevel}=await import('./layout.js');
 const s=createSimulation(()=>.32);
 startDay(s);
 const dev=s.employees.filter(e=>floorLevel(e.homeFloor)===2);
 assert.equal(dev.length,12);
 for(const dept of new Set(dev.map(e=>e.dept)))assert.equal(dev.filter(p=>p.dept===dept).length,3);
 assert.equal(floorLevel(s.employees.find(e=>e.role==='대표').homeFloor),3);
 while(s.time<250)tick(s,.25);
 assert.ok(dev.every(e=>e.visible));
 const record=s.office.minutes[0];
 delegate(s,record.id,record.title+' 후속 보고',record.dept);
 const job=s.office.jobs[0];
 while(s.time<390&&!job.report)tick(s,.25);
 assert.equal(job.report.sections.length,5);
 assert.doesNotMatch(JSON.stringify(job.report),/화장실|휴식 중|출근 중|복귀 중|재실/);
 assert.ok(job.report.sections.some(([name])=>name==='사업 위험'));
 assert.ok(s.office.mail.some(m=>m.reportId===record.id));
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}};
 saveSimulation(s,storage);
 assert.deepEqual(loadSimulation(storage).office.jobs[0].report,job.report);
});

test('five fixed desks per team, two hires reuse empty engineering seats',async()=>{
 const {occupied,vacancy}=await import('./personnel.js');
 const s=createSimulation(()=>.4);
 const team=d=>s.employees.filter(e=>e.dept===d);
 assert.deepEqual([4,5,7].map(d=>team(d).length),[4,4,5]);
 assert.equal(vacancy(s,4),3);
 assert.equal(vacancy(s,5),3);
 assert.equal(vacancy(s,7),-1);
 const {executiveOffice}=await import('./simulation.js');
 executiveOffice(s).requests=[0,1].map(i=>({kind:'hire',target:3,candidate:'테스트'+i,ready:true,status:'승인'}));
 startDay(s);
 assert.ok(occupied(s,3));
 const storage={setItem(k,v){this.v=v},getItem(){return this.v}};
 saveSimulation(s,storage);
 for(const sim of [s,loadSimulation(storage)]){
  const dev=sim.employees.filter(e=>e.dept===3);
  assert.deepEqual(dev.map(e=>e.seat).sort(),[0,1,2,3,4]);
  assert.equal(new Set(dev.map(e=>e.home.join(','))).size,5);
  assert.ok(dev.every(e=>e.home[1]<=-4));
 }
});
