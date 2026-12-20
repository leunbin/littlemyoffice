import {reviewFor} from './reviews.js';
import {assignDesk,vacancy,onboard,occupied,payroll,scheduleRecruitment} from './personnel.js';
import {DEPTS,DEPARTMENT_LAYOUT,DEPT_FLOORS} from './departments.js';
export {DEPTS,DEPARTMENT_LAYOUT,DEPT_FLOORS} from './departments.js';
import {meetingSeatsForFloor,meetingRoomForFloor,meetingRoomName,pantryPositionForFloor,elevatorQueuePoint,floorLevel,ENTRANCE_HALL,elevatorLanding,STAFF_ROOM,CAFE,DIETITIAN_OFFICE,KITCHEN_WORKFLOWS,CAFETERIA,CAFETERIA_SEATS,STOCKROOM,DOCUMENT_STATION,TEAM_CENTERS,TEAM_SEATS,ROOM_SEATS,CEO_HOME,ENTRY,PANTRY_SPOTS,ROOMS,LOBBY,RESTROOMS,TOUR_STOPS,ACTIVITY_VENUES,pantrySpotsForFloor,planRoute} from './layout.js';
export {ROOM_SEATS} from './layout.js';
export const FLOOR_NAMES=['1F · 고객과 만나는 공간','2F · 기획·디자인','4F · 경영·대표실','B1 · 식당·카페','3F · 개발센터'];
import {LOADING_BAY,LOBBY_DELIVERY,TRAY_RETURN,CAFE_OPEN_AT,CAFE_DINING_DOOR,CAFETERIA_CLEANING_SPOTS,CAFETERIA_STAFF_MEAL_SEATS,KITCHEN_DELIVERY_RECEIPT} from './layout.js';

const FIRST_DELIVERY = -120;
const LUNCH_SERVICE_AT=420;
const COOK_MEAL_AT=LUNCH_SERVICE_AT-60;
const COOK_MEAL_END=COOK_MEAL_AT+30;
const COOK_SHIFT_END=720;
const COOK_WRAP_UP_AT=COOK_SHIFT_END-60;

function makeBasementDeliveries(time){
 return [
  {id:'kitchen-freight',at:FIRST_DELIVERY,name:'식당 식자재 배송',drivers:[310,311],groups:LOADING_BAY.kitchenGroups},
  {id:'cafe-freight',at:0,name:'카페 재고 배송',drivers:[312,313],groups:LOADING_BAY.cafeGroups},
 ].map(delivery=>({...delivery,status:time>delivery.at?'지나간 일정':'예정',boxes:delivery.groups.flat().map(()=>'truck')}));
}

function freightGroups(delivery){
 return delivery.groups??delivery.boxes.map((_,i)=>[i]);
}

function routeFreightDriver(driver,target,outside){
 const {door:[x,z],floor}=LOADING_BAY;
 const entrance=[x-1,z];
 driver.path=outside
  ? [...planRoute(driver.pos,entrance,floor),[x,z],target]
  : [[x,z],entrance,...planRoute(entrance,target,floor)];
}

function cancelBasementDeliveries(s){
 for(const delivery of s.basementDeliveries??[])if(delivery.status!=='완료')delivery.status='취소';
 for(const driver of s.visitors.filter(e=>e.freight)){
  driver.visible=false;
  driver.path=[];
  driver.carrying=null;
 }
}

const FREIGHT_UNPACKING={
 opening:{next:'sorting',duration:4,state:'박스 개봉 중'},
 sorting:{next:'folding',duration:2,state:'내용물을 꺼내 정리 중'},
 folding:{next:'recycling',duration:0,state:'빈 박스 접는 중'},
};

function beginUnpacking(s,person,delivery,index){
 delivery.boxes[index]='opening';
 person.freightWorkUntil=s.time+2;
 person.carrying=null;
 person.state=FREIGHT_UNPACKING.opening.state;
}

function tickUnpacking(s,person,delivery,index){
 const kitchen=delivery.id==='kitchen-freight';
 const phase=delivery.boxes[index];
 if(phase==='recycling'){
  person.carrying=null;
  delete person.freightWorkUntil;
  delivery.boxes[index]='stored';
  const job=kitchen?(s.cardboard??={}):(delivery.cardboard??={});
  job.lastBy=person.id;
  return true;
 }
 const step=FREIGHT_UNPACKING[phase];
 if(!step||s.time<(person.freightWorkUntil??person.freightSortUntil??s.time))return false;
 delivery.boxes[index]=step.next;
 person.freightWorkUntil=s.time+step.duration;
 if(step.next==='recycling'){
  person.carrying='접은 박스';
  person.state='접은 박스를 모아두러 이동 중';
  route(person,kitchen?LOADING_BAY.cardboard:LOADING_BAY.cafeCardboard,LOADING_BAY.floor);
 }else person.state=FREIGHT_UNPACKING[step.next].state;
 return false;
}

function tickCardboardCollection(s,delivery){
 const kitchen=delivery.id==='kitchen-freight';
 const pile=kitchen?LOADING_BAY.cardboard:LOADING_BAY.cafeCardboard;
 const job=kitchen?s.cardboard:delivery.cardboard;
 if(!job||job.finished)return;
 const person=s.employees.find(e=>e.id===(job.collector??job.lastBy)&&e.visible)
  ??(job.collector==null?s.employees.find(e=>e.visible&&e.floor===LOADING_BAY.floor&&!e.path.length&&
    (kitchen?e.cafeteria&&e.role!=='영양사'&&!e.casualClothes&&!e.assignment:e.cafe&&e.assignment==='cafe-shift')):null);
 if(!person)return;
 if(job.collector==null){
  if(!delivery.boxes.every(box=>box==='stored'))return;
  job.count=delivery.boxes.length;
  job.collector=person.id;
  person.assignment='cardboard-recycling';
  person.state='접은 박스 더미를 수거하러 이동 중';
  if(Math.hypot(person.pos[0]-pile[0],person.pos[1]-pile[1])<.05)person.path=[];
  else route(person,pile,LOADING_BAY.floor);
 }
 if(!person.path.length&&!person.carrying){
  person.carrying='접은 박스 더미';
  person.state='접은 박스를 한꺼번에 분리수거하러 이동 중';
  route(person,LOADING_BAY.recycling,LOADING_BAY.floor);
 }else if(!person.path.length){
  job.finished=true;
  person.carrying=null;
  person.assignment=person.cafe?'cafe-shift':null;
  person.state=person.cafe?'분리수거 완료 · 카페로 복귀 중':'분리수거 완료 · 조리실로 복귀 중';
  route(person,person.home,LOADING_BAY.floor);
  log(s,`지하 하역장 옆에서 접은 박스 ${job.count}개 분리수거 완료`);
 }
}

function tickBasementDeliveries(s){
 const {floor,door:[,z],truckRearX,kitchenDrop,kitchenStock,cafeStock,cafeStorage}=LOADING_BAY;
 for(const delivery of s.basementDeliveries){
  const kitchen=delivery.id==='kitchen-freight';
  const groups=freightGroups(delivery);
  const stock=kitchen?kitchenDrop:cafeStock;
  if(delivery.status==='예정'&&s.time>=delivery.at){
   delivery.status='하역 중';
   delivery.arrivedAt=s.time;
   for(const [lane,id] of delivery.drivers.entries()){
    const rear=[truckRearX-.35,z+(lane===0?-.55:.55)];
    s.visitors.push({
     id,name:`배송 기사 ${lane+1}`,role:'배송 기사',dept:-3,floor,homeFloor:floor,
     home:rear,pos:[...rear],path:[],visible:true,state:'트럭에서 상자 내리는 중',
     appearance:{...appearanceFor(id),top:kitchen?'#34586e':'#49715e'},
     freight:{box:groups[lane][0],pickupAt:s.time+1.5+lane*.45},
    });
   }
   log(s,`${delivery.name} · 지하 하역장에 트럭 도착`);
  }
  if(!['하역 중','식자재 정리 중','카페 재고 정리 중'].includes(delivery.status))continue;
  for(const id of delivery.drivers){
   const driver=s.visitors.find(e=>e.id===id);
   if(!driver?.visible||driver.path.length||driver.assignment==='cardboard-recycling')continue;
   const job=driver.freight;
   if(delivery.receipt?.phase==='placing'&&delivery.receipt.driver===id){
    delivery.receipt.phase='waiting';
    driver.carrying=null;driver.state='영수증 전달 완료 · 트럭으로 돌아가는 중';
    routeFreightDriver(driver,driver.home,true);continue;
   }
   const groupIndex=groups.findIndex(group=>group[0]===job.box);
   const group=groups[groupIndex];
   const target=stock[groupIndex%stock.length];
   if(driver.carrying){
    group.forEach(i=>{delivery.boxes[i]='staged';});
    driver.carrying=null;
    job.box=groups[groupIndex+2]?.[0]??delivery.boxes.length;
    job.pickupAt=s.time+2;
    if(kitchen&&!delivery.receipt){
     delivery.receipt={phase:'placing',driver:id};
     driver.carrying='영수증';driver.state='식당에 식자재 영수증을 놓으러 이동 중';
     route(driver,KITCHEN_DELIVERY_RECEIPT.pickup,floor);
    }else{
     driver.state='트럭으로 돌아가는 중';routeFreightDriver(driver,driver.home,true);
    }
   }else if(job.box>=delivery.boxes.length){
    driver.visible=false;
   }else if(s.time>=job.pickupAt){
    driver.carrying=group.length;
    group.forEach(i=>{delivery.boxes[i]='in-transit';});
    driver.state=kitchen?'식자재 상자 운반 중':'카페 재고 운반 중';
    routeFreightDriver(driver,target,false);
   }
  }
  if(delivery.departedAt==null&&delivery.drivers.every(id=>!s.visitors.find(e=>e.id===id)?.visible)){
   delivery.departedAt=s.time;
   delivery.status=kitchen?'식자재 정리 중':'카페 재고 정리 중';
  }
  const staff=s.employees.filter(e=>kitchen?e.cafeteria&&e.role!=='영양사':e.cafe);
  const staged=group=>group?.findLast(i=>delivery.boxes[i]==='staged');
  for(const [slot,e] of staff.entries()){
    if(!e.visible||e.floor!==floor||e.path.length||e.elevatorRide)continue;
    const assigned=e.assignment===delivery.id;
    const kitchenBoxes=delivery.groups?groups[slot]:groups.filter((_,i)=>i%staff.length===slot).flat();
    const index=assigned?(e.freightBox??slot):kitchen?staged(kitchenBoxes)
     :groups.map(staged).find(i=>i!=null&&!staff.some(worker=>worker.freightBox===i));
    const groupIndex=groups.findIndex(group=>group.includes(index));
    if(assigned){
     if(delivery.boxes[index]==='staged'){
      delivery.boxes[index]='carried';
      e.carrying=1;
      e.state=kitchen?'식자재 상자를 조리실로 옮기는 중':`카페 재고 운반 중 · ${LOADING_BAY.cafeStockLabels[groupIndex]}`;
      route(e,kitchen?kitchenStock[slot]:cafeStorage[groupIndex],floor);
     }else if(delivery.boxes[index]==='carried'){
      beginUnpacking(s,e,delivery,index);
     }else if(tickUnpacking(s,e,delivery,index)){
      e.assignment=kitchen?null:'cafe-shift';
      e.kitchenAction=null;
      delete e.freightBox;
      delete e.freightSortUntil;
      e.state=kitchen?'조리실 자리로 복귀 중':'카페 자리로 복귀 중';
      route(e,e.home,floor);
     }
    }else if(index!=null&&
      (kitchen?!e.assignment&&!e.casualClothes:e.assignment==='cafe-shift'&&e.shiftStarted&&!e.shiftEnded&&(e.shiftEnd==null||s.time<e.shiftEnd))){
     e.assignment=delivery.id;
     e.freightBox=index;
     e.kitchenAction=null;
     e.kitchenTool=null;
     e.kitchenJob=null;
     e.baristaAction=null;
     e.state=kitchen?'식자재 수령하러 이동 중':'카페 재고 수령하러 이동 중';
     route(e,stock[kitchen?slot:groupIndex],floor);
    }
  }
  if(delivery.departedAt!=null&&delivery.boxes.every(box=>box==='stored')){
   delivery.status='완료';
   log(s,`${delivery.name} · ${kitchen?'조리원 식자재 정리 완료':'카페 재고 입고 완료'}`);
  }
 }
 for(const delivery of s.basementDeliveries)tickCardboardCollection(s,delivery);
}

const CLOTHES=['#b47e8b','#687b98','#d1b39a','#a59ab9','#646375','#cca2ae','#789095','#c2937a','#9c87ac','#8996af','#b69e83','#7e727a','#d0a3a0'];
export function appearanceFor(id){return {skin:['#efc6a6','#dca783','#b98061','#f5d8bf','#c58c6d'][id%5],hair:['#3c3037','#705141','#ad805b','#493e4c','#b79b83','#514542'][id%6],top:CLOTHES[id%CLOTHES.length],trousers:['#514b5e','#756c79','#646c7c','#8e817b'][id%4],style:id%6,glasses:id%4===1,height:0.94+(id%5)*0.035,build:0.9+(id%3)*0.1,accessory:id%5};}
function leadershipRounds(random=Math.random){
 const batchSize=meetingSeatsForFloor(2).length-1,count=Math.ceil(DEPTS.length/batchSize),room=0;
 return Array.from({length:count},(_,part)=>({id:`leadership-${part}`,kind:'leadership',dept:null,departments:DEPTS.map((_,i)=>i).slice(part*batchSize,(part+1)*batchSize),part:part+1,parts:count,room,floor:2,round:DEPTS.length+part,at:120*(DEPTS.length+3+part),status:'waiting',started:null,ended:null}));
}
export function makeSchedule(random=Math.random){
  const ids=DEPTS.map((_,i)=>i);
  for(let i=ids.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
  // Pair independent floors so each room keeps its hour between starts.
  const meetings=[];
  for(let round=0;ids.length;round++){
   const next=ids.shift();
   const other=ids.findIndex(d=>DEPT_FLOORS[d]!==DEPT_FLOORS[next]);
   const pair=other<0?[next]:[next,...ids.splice(other,1)];
   for(const dept of pair){
    const floor=DEPT_FLOORS[dept];
    meetings.push({id:'team-'+dept,kind:'team',dept,room:floor===2?0:floor===0?(round<2?1:0):DEPARTMENT_LAYOUT[dept].x>0?0:1,floor,round,at:120*(round+1+(round>=2?1:0)+(round>=3?1:0)),status:'waiting',started:null,ended:null});
   }
  }
  const last=meetings.at(-1);
  meetings.push(...leadershipRounds(random).map((m,i)=>({...m,at:last.at+120*(i+1)})));
  return meetings;
}
export function getMeetingMembers(s,m){const members=s.employees.filter(e=>m.kind==='leadership'?e.role==='대표'||e.role==='팀장'&&(!m.departments||m.departments.includes(e.dept)):e.dept===m.dept);return m.kind==='leadership'?members.sort((a,b)=>Number(b.role==='대표')-Number(a.role==='대표')):members;}
export function getMeetingName(m){return m.kind==='leadership'?`대표 · 팀장 회의${m.parts>1?` ${m.part}/${m.parts}`:''}`:`${DEPTS[m.dept].name} 정기 회의`;}
export function createSimulation(random=Math.random){
  const employees=DEPTS.flatMap((d,dept)=>d.names.map((name,seat)=>{
   const id=d.ids?.[seat]??(dept<7?dept*5+seat:dept===7?37+seat:1000+dept*100+seat);
   const bay=DEPARTMENT_LAYOUT[dept],lead=seat===d.names.length-1;
   const spec=TEAM_SEATS[lead?TEAM_SEATS.length-1:seat];
   return {id,name,dept,seat:lead?4:seat,floor:0,homeFloor:bay.floor,personality:['집중형','사교형','커피 애호가','꼼꼼함','멘토형'][id%5],energy:100,mood:'좋음',role:lead?'팀장':'팀원',home:[bay.x+spec.offset[0],spec.offset[1]+bay.zOffset],facing:spec.facing,appearance:appearanceFor(id),pos:[...ENTRY],visible:false,path:[],state:'퇴근',next:0};
  }));
  employees.push({id:35,name:'이정우',dept:-1,floor:0,homeFloor:2,personality:'멘토형',energy:100,mood:'좋음',seat:0,role:'대표',home:[...CEO_HOME],facing:Math.PI,appearance:appearanceFor(35),pos:[...ENTRY],visible:false,path:[],state:'퇴근',next:0});
  employees.push(createReceptionist());
  for(let i=0;i<5;i++)employees.push({...createReceptionist(),id:42+i,name:['김영숙','박정희','이순자','최미경','정다영'][i],role:i===4?'영양사':'식당 아주머니',cafeteria:true,dept:-3,homeFloor:3,home:[...(i===4?DIETITIAN_OFFICE.seat:CAFETERIA.staffSpots[i])],facing:0,duties:['식재료 손질 · 전처리','밥 · 국 조리','반찬 조리 · 배식','식기 세척 · 조리실 위생','식단 작성 · 영양 분석 · 검수 · 위생 관리'][i],appearance:{...appearanceFor(42+i),top:'#fafbf5',trousers:'#d6ded8',style:2,accessory:1},state:'퇴근'});
  for(let i=0;i<5;i++){
   const manager=i===0,slot=manager?2:(i-1)%2;
   employees.push({...createReceptionist(),id:47+i,name:['한지민','김유나','박민수','이소희','정우진'][i],dept:-4,cafe:true,role:manager?'커피숍 점장':'커피숍 알바생',homeFloor:3,home:[...CAFE.staff[slot]],shiftStart:i===3?480:i===4?600:0,shiftEnd:i===1?480:i===2?600:null,barSlot:slot,duties:manager?'매장 운영 · 원두·재고 관리 · 주문 응대':'주문·결제 · 커피 제조 · 매장 정리',appearance:{...appearanceFor(47+i),top:'#f1eee3',trousers:'#46584e',style:2,accessory:1}});
  }
  return {workflowVersion:8,mode:'idle',time:0,day:0,activeFloor:0,followId:null,schedule:[],clientMeetings:[],interviews:[],deliveries:[],visitors:[],projects:[],events:[],logs:[],random,employees};
}
function createReceptionist(){return {id:36,name:'서지은',dept:-2,seat:0,role:'안내 담당',stationary:true,floor:0,homeFloor:0,personality:'친절함',energy:100,mood:'좋음',home:[...LOBBY.staff],facing:Math.PI,appearance:appearanceFor(36),pos:[...ENTRY],visible:false,path:[],state:'퇴근',next:0};}
function receptionistStatus(s,e){if(s.time<(e.contactUntil||0))return e.state;const notified=s.interviews.find(m=>m.status==='방문객 도착'&&m.notifiedAt!=null);return notified?`${notified.name} 담당자 도착 확인 중`:'방문객 응대 대기';}
function log(s,message){s.logs.unshift({time:s.time,message});s.logs=s.logs.slice(0,30);}
export function route(e,target,floor=e.homeFloor??0,useCafeDiningDoor=false){
 if(e.elevatorRide){e.elevatorRide.redirect={target:[...target],floor};return;}
 if(e.liftRequest?.to===floor&&Math.hypot(e.liftRequest.target[0]-target[0],e.liftRequest.target[1]-target[1])<.01)return;
 e.liftRequest=null;e.liftIndex=null;
 if(e.floor===floor){e.path=planRoute(e.pos,target,floor,useCafeDiningDoor);return;}
 e.liftRequest={from:e.floor,to:floor,target:[...target]};
 const waiting=[ENTRANCE_HALL.liftX,.2];
 e.path=[...planRoute(e.pos,waiting,e.floor),[...waiting,floor]];
}
const LIFT_CAPACITY=12;
const newLift=()=>({floor:0,position:0,target:0,phase:'idle',remaining:0,passengers:[],trips:0,served:0});
function assignElevators(s){
 const people=[...s.employees,...s.visitors];
 for(const e of people){
  const request=e.liftRequest;if(!e.visible||!request||e.liftIndex!=null||e.elevatorRide)continue;
  request.at??=s.time;
  const scored=s.elevators.map((lift,index)=>{
   const reserved=people.filter(p=>p!==e&&p.visible&&p.liftIndex===index&&p.liftRequest);
   const sameTrip=reserved.filter(p=>p.liftRequest.from===request.from&&p.liftRequest.to===request.to);
   const fromLevel=floorLevel(request.from),toLevel=floorLevel(request.to);
   const enRoute=lift.phase==='moving',targetLevel=floorLevel(lift.target);
   const occupied=lift.passengers.length>0;
   let seconds=Math.abs(lift.position-fromLevel)*2.5;
   if(enRoute)seconds=(Math.abs(targetLevel-lift.position)+Math.abs(targetLevel-fromLevel))*2.5+2.6;
   if(occupied&&!enRoute)seconds=(Math.abs(floorLevel(lift.destination)-lift.position)+Math.abs(floorLevel(lift.destination)-fromLevel))*2.5+2.6+(lift.remaining??0);
   if(!occupied&&lift.floor===request.from&&['opening','open'].includes(lift.phase))seconds=0;
   const batches=new Set(reserved.map(p=>`${p.liftRequest.from}/${p.liftRequest.to}`)).size;
   seconds+=batches*2.6+reserved.length*.25;
   if(sameTrip.length&&sameTrip.length<LIFT_CAPACITY)seconds-=2;
   if(enRoute&&Math.sign(targetLevel-lift.position)!==Math.sign(toLevel-fromLevel))seconds+=1.5;
   if(sameTrip.length>=LIFT_CAPACITY)seconds+=12;
   return {index,score:seconds};
  }).sort((a,b)=>a.score-b.score);
  const index=scored[0].index;
  const reservedSlots=new Set(people.filter(p=>p!==e&&p.visible&&p.liftIndex===index&&p.liftRequest?.from===request.from).map(p=>p.liftRequest.slot));
  let slot=0;while(reservedSlots.has(slot))slot++;
  request.slot=slot;e.liftIndex=index;
  const origin=elevatorQueuePoint(index,slot),destination=elevatorLanding(request.to,index);
  e.path=[...planRoute(e.pos,origin,request.from),[...origin,request.to],...planRoute(destination,request.target,request.to)];
 }
}
function tickElevator(s,dt){
 s.elevators??=[s.elevator??newLift(),newLift()];
 s.elevator=s.elevators[0];
 assignElevators(s);
 for(const e of [...s.employees,...s.visitors])if(e.liftRequest&&e.path[0]?.length===3)e.liftRequest.arrivedAt??=s.time;
 s.elevators.forEach((lift,index)=>tickLift(s,dt,lift,index));
}
function tickLift(s,dt,lift,index){
 const people=[...s.employees,...s.visitors];
 const waiting=()=>people.filter(e=>e.visible&&!e.elevatorRide&&(e.liftIndex??0)===index&&e.path[0]?.length===3).sort((a,b)=>(a.liftRequest?.at??0)-(b.liftRequest?.at??0));
 const moveTo=floor=>{lift.target=floor;lift.phase='moving';};
 if(lift.phase==='idle'){
  const next=waiting()[0];if(!next)return;
  if(lift.floor!==next.floor)moveTo(next.floor);
  else {lift.phase='opening';lift.remaining=.7;}
 }else if(lift.phase==='moving'){
  const step=dt/2.5,distance=floorLevel(lift.target)-lift.position;
  lift.position+=Math.sign(distance)*Math.min(Math.abs(distance),step);
  if(Math.abs(lift.position-floorLevel(lift.target))<.001){lift.floor=lift.target;lift.position=floorLevel(lift.target);lift.phase='opening';lift.remaining=.7;}
 }else if(lift.phase==='opening'){
  lift.remaining-=dt;
  if(lift.remaining>0)return;
  for(const id of lift.passengers){
   const e=people.find(person=>person.id===id);if(!e)continue;
   const redirect=e.elevatorRide?.redirect;
   e.floor=lift.floor;e.pos=elevatorLanding(lift.floor,index);e.elevatorRide=null;
   lift.served=(lift.served??0)+1;
   if(e.path[0]?.length===3)e.path.shift();
   if(redirect)route(e,redirect.target,redirect.floor);
  }
  lift.passengers=[];
  const queue=waiting().filter(e=>e.floor===lift.floor);
  const destination=queue[0]?.path[0][2];
  for(const e of queue.filter(e=>e.path[0][2]===destination).slice(0,LIFT_CAPACITY)){
   const waited=Math.max(0,s.time-(e.liftRequest?.arrivedAt??s.time));
   s.transportStats??={boarded:0,totalWait:0,maxWait:0};
   s.transportStats.boarded++;s.transportStats.totalWait+=waited;s.transportStats.maxWait=Math.max(s.transportStats.maxWait,waited);
   e.liftRequest=null;e.elevatorRide={destination,index};lift.passengers.push(e.id);
  }
  lift.destination=destination;lift.phase='open';lift.remaining=1.2;
 }else if(lift.phase==='open'){
  lift.remaining-=dt;if(lift.remaining<=0){lift.phase='closing';lift.remaining=.7;}
 }else if(lift.phase==='closing'){
  lift.remaining-=dt;if(lift.remaining<=0){if(lift.passengers.length){lift.trips=(lift.trips??0)+1;moveTo(lift.destination);}else lift.phase='idle';}
 }
}
function work(s,e){if(e.cafe){e.state='커피숍 주문·제조 업무 중';return;}if(e.cafeteria){e.state=e.duties+' 중';return;}e.state=e.stationary?receptionistStatus(s,e):e.role==='대표'?'경영 현황 확인 중':e.role==='팀장'?'팀 업무 검토 중':DEPTS[e.dept].tasks[Math.floor(s.random()*DEPTS[e.dept].tasks.length)];e.next=s.time+25+s.random()*30;}
export function startDay(s){if(s.mode!=='idle')return;s.mode='working';s.lunch=null;s.cafeteriaRecord=null;s.cafe={queue:[],sales:[],open:false};s.elevator=null;s.elevators=null;s.transportStats=null;s.time=FIRST_DELIVERY;s.basementDeliveries=makeBasementDeliveries(s.time);s.cardboard=null;s.day=(s.day||0)+1;executiveOffice(s);s.followId=null;s.schedule=makeSchedule(s.random);s.logs=[];onboard(s,appearanceFor);s.employees.forEach((e,i)=>{e.visible=false;e.floor=0;e.pos=[...ENTRY];e.path=[];e.state='출근 대기';e.next=e.cafe?e.shiftStart:e.cafeteria?FIRST_DELIVERY:-119+i*0.42;delete e.freightSortUntil;delete e.freightWorkUntil;delete e.freightBox;if(e.cafe)e.state='교대 출근 대기';e.shiftStarted=false;e.shiftEnded=false;e.baristaAction=null;e.coffeeVisit=null;e.coffeePeriods={};e.coffeeCup=false;e.nextCoffeeAt=70+(e.id%13)*13;e.visiting=null;e.meetingSeat=null;e.meetingKind=null;e.assignment=null;e.pendingInterview=null;e.pendingClient=null;e.restroom=null;e.documentTask=null;e.supplyTask=null;e.elevatorRide=null;e.liftRequest=null;e.liftIndex=null;e.carrying=null;e.kitchenJob=null;e.kitchenTool=null;e.kitchenAction=null;e.afternoonJob=null;e.casualClothes=!!e.cafeteria;e.changingJob=null;e.earlyDeparture=false;e.meal=null;e.mealStartedAt=null;e.mealEndsAt=null;e.mealFinishedAt=null;e.lunchStep=null;e.lunchSeat=null;e.lunchWaitUntil=null;e.restroomPreference=e.id%2;e.restroomAt=300+(e.id%9)*19+s.random()*180;});setupBusinessDay(s);log(s,'좋은 아침! 팀별 회의 1회와 대표·팀장 회의가 배정됐어요.');}
export function endDay(s){if(s.mode!=='working')return;s.mode='leaving';s.schedule.forEach(m=>{if(m.status!=='done')m.status='cancelled';});s.interviews.forEach(m=>{if(m.status!=='완료')m.status='취소';});s.clientMeetings.forEach(m=>{if(m.status!=='완료')m.status='취소';});s.events.forEach(event=>{if(event.status!=='완료')event.status='취소';});(s.deliveries||[]).forEach(d=>{if(d.status!=='완료')d.status='취소';});cancelBasementDeliveries(s);s.visitors.forEach(e=>{if(e.visible){e.state='퇴장 중';route(e,ENTRY,0);}});s.employees.forEach(e=>{e.assignment=null;e.pendingInterview=null;e.pendingClient=null;e.restroom=null;e.documentTask=null;e.supplyTask=null;e.carrying=null;e.coffeeVisit=null;e.coffeeCup=false;e.meal=null;e.kitchenJob=null;e.kitchenTool=null;});s.supplyJobs?.forEach(job=>{if(job.status!=='done')job.status='cancelled';});s.employees.forEach(e=>{if(e.visible){if(e.cafeteria&&e.role!=='영양사'&&!e.casualClothes){beginStaffChanging(s,e,true);}else{e.changingJob=null;e.state='퇴근 중';route(e,ENTRY,0);}}else e.state='퇴근';});log(s,'오늘도 수고했어요. 모든 직원이 퇴근합니다.');}
export function tick(s,dt){
  if(s.mode==='idle')return;s.time+=dt;
  if(s.mobilityVersion!==1){
    s.mobilityVersion=1;
    for(const e of s.employees)if(!e.restroom)e.restroomAt=Math.max(e.restroomAt??0,s.time+240+(e.id%9)*19);
  }
  tickStaffChanging(s);
  if(s.mode==='working'){
    tickBasementDeliveries(s);
    if(s.time>=0)tickCafe(s);
    tickKitchen(s);
  }
  const lunchActive=s.mode==='working'&&tickLunch(s);
  tickElevator(s,dt*(lunchActive?2.5:1));
  if(s.mode==='working'){
    const ceo=s.employees.find(e=>e.role==='대표');
    if(ceo&&!lunchActive){
      ceo.homeFloor=2;ceo.home=[...CEO_HOME];
      const liveInterview=id=>s.interviews.some(m=>m.id===id&&!['완료','취소','퇴장 중'].includes(m.status));
      if(ceo.pendingInterview&&!liveInterview(ceo.pendingInterview))ceo.pendingInterview=null;
      if(ceo.assignment&&ceo.assignment!=='event'&&!ceo.assignment.startsWith('office-')&&!liveInterview(ceo.assignment))ceo.assignment=null;
      const inMeeting=s.schedule.some(m=>['gathering','active'].includes(m.status)&&getMeetingMembers(s,m).some(e=>e.id===ceo.id));
      if(ceo.visible&&!ceo.path.length&&!ceo.assignment&&!ceo.pendingInterview&&!ceo.restroom&&!inMeeting&&ceo.floor!==2){ceo.visiting=null;ceo.state='회장실로 복귀 중';route(ceo,CEO_HOME,2);}
    }
  }
  for(const e of [...s.employees,...s.visitors]){
    if(s.mode==='working'&&e.state==='출근 대기'&&s.time>=e.next){e.visible=true;if(e.role==='영양사')e.casualClothes=true;if(e.cafeteria&&e.role!=='영양사'){beginStaffChanging(s,e);}else{e.state='출근 중';route(e,e.home);}}
    if(!e.visible)continue;
    if(e.elevatorRide||e.path[0]?.length===3)continue;
    if(e.path.length){const p=e.path[0],dx=p[0]-e.pos[0],dz=p[1]-e.pos[1],dist=Math.hypot(dx,dz),speed=lunchActive&&e.assignment==='lunch'&&!e.cafeteria?(typeof e.lunchStep==='number'?14:8.4):2.8,step=dt*speed;if(dist<=step){e.pos=p.slice(0,2);if(p.length===3)e.floor=p[2];e.path.shift();}else{e.pos[0]+=dx/dist*step;e.pos[1]+=dz/dist*step;}}
    if(!e.path.length){
      if(e.state==='퇴장 중'){e.visible=false;e.state='퇴장 완료';}
      else if(e.assignment||e.restroom||['지원자','외부 기업','배송 기사'].includes(e.role))continue;
      else if(e.state==='퇴근 중'){e.visible=false;e.state='퇴근';}
      else if(['출근 중','자리로 이동 중','회장실로 복귀 중'].includes(e.state))work(s,e);
      else if(e.state==='회의실로 이동 중')e.state='회의 대기';
      else if(e.state==='탕비실로 이동 중'){e.state='커피 마시는 중';e.next=s.time+5+s.random()*3;}
      else if(e.state==='동료에게 이동 중'){e.state='동료와 협업 중';e.next=s.time+6;}
      else if(e.state==='회의 참관 이동 중'){e.state='회의 참관 중';e.next=s.time+7;}
      else if(e.cafeteria||e.cafe){continue;}
      else if(e.stationary){e.state=receptionistStatus(s,e);}
      else if(s.mode==='working'&&s.time>=0&&s.time>e.next&&!e.pendingInterview&&!e.pendingClient&&!['회의 중','회의 대기'].includes(e.state)){
        if(['커피 마시는 중','동료와 협업 중','회의 참관 중'].includes(e.state)){e.state='자리로 이동 중';route(e,e.home);}
        else if(e.role==='대표'){if(e.floor!==2||Math.hypot(e.pos[0]-CEO_HOME[0],e.pos[1]-CEO_HOME[1])>0.2){e.state='회장실로 복귀 중';route(e,CEO_HOME,2);continue;}const active=s.schedule.find(m=>m.status==='active'&&m.floor===e.floor);if(active){e.visiting=active.room;e.state='회의 참관 이동 중';route(e,meetingRoomForFloor(active.floor,active.room).visitor,active.floor);}else e.next=s.time+10;}
        else if(e.dept===7&&(s.deliveries||[]).some(d=>s.time>=d.at&&!['완료','취소'].includes(d.status))){work(s,e);}
        else if(s.random()<.015&&startSupplyPickup(s,e)){}
        else if(s.random()<.035&&startDocumentTask(s,e)){}
        else if(s.random()<(e.personality==='커피 애호가'||e.energy<40?0.045:0.012)){e.state='탕비실로 이동 중';route(e,pantrySpotsForFloor(e.homeFloor)[e.id%PANTRY_SPOTS.length]);}
        else if(s.random()<(e.personality==='사교형'?0.12:0.025)){const coworker=s.employees.find(person=>person.dept===e.dept&&person.seat===(e.seat+1)%DEPTS[e.dept].names.length);if(!coworker)continue;e.state='동료에게 이동 중';route(e,[coworker.home[0]+0.55,coworker.home[1]]);}
        else work(s,e);
      }
    }
  }
  if(s.mode==='leaving'){if([...s.employees,...s.visitors].every(e=>!e.visible)){s.mode='idle';log(s,'모두 퇴근했어요. 다음 출근을 기다립니다.');}return;}
  if(lunchActive||s.time<0)return;
  tickDocumentTasks(s);
  tickBusiness(s,dt);
  runOffice(s,dt);
  for(const m of s.schedule){
    const members=getMeetingMembers(s,m),previous=s.schedule.filter(x=>x.round<m.round&&(m.kind==='leadership'||x.floor===m.floor));
    const bounds=meetingRoomForFloor(m.floor,m.room).bounds;
    const roomClear=s.employees.every(e=>!e.visible||e.floor!==m.floor||e.pos[0]<bounds.left||e.pos[0]>bounds.right||e.pos[1]<bounds.front||e.pos[1]>bounds.back);
    if(m.status==='waiting'&&(m.kind!=='leadership'||s.clientMeetings.every(x=>['완료','취소'].includes(x.status)))&&!s.interviews.some(x=>m.floor===0&&m.room===0&&['안내 중','면접 준비','면접 중'].includes(x.status))&&!s.clientMeetings.some(x=>x.floor===m.floor&&x.room===m.room&&['이동 중','미팅 중'].includes(x.status))&&s.time>=m.at-30&&members.every(e=>e.visible&&!e.assignment&&!e.pendingInterview&&!e.pendingClient&&!e.restroom&&e.state!=='출근 중'&&!['회의 중','회의 대기','회의실로 이동 중'].includes(e.state))&&previous.every(x=>x.status==='done')&&s.schedule.filter(x=>['gathering','active'].includes(x.status)).length<2&&roomClear&&!s.schedule.some(x=>x!==m&&x.room===m.room&&x.floor===m.floor&&['gathering','active'].includes(x.status))){m.status='gathering';members.forEach((e,i)=>{e.state='회의실로 이동 중';e.meetingSeat=i;e.meetingKind=m.kind;route(e,meetingSeatsForFloor(m.floor,m.room)[i],m.floor);});log(s,`${getMeetingName(m)} · ${meetingRoomName(m.floor,m.room)}로 이동해요.`);}
    if(m.status==='gathering'&&s.time>=m.at&&s.time>=Math.max(-120,...[...s.schedule,...s.clientMeetings].filter(x=>x!==m&&x.floor===m.floor&&x.started!=null).map(x=>x.started))+120&&members.every(e=>e.state==='회의 대기')){m.status='active';m.started=s.time;members.forEach(e=>e.state='회의 중');log(s,`${getMeetingName(m)} · ${members.length}명이 모여 시작했어요.`);}
    if(m.status==='active'&&s.time-m.started>=20){m.status='done';m.ended=s.time;m.notes=meetingNotes(s,m);members.forEach(e=>{e.state='자리로 이동 중';e.meetingSeat=null;e.meetingKind=null;route(e,e.home);});const ceo=s.employees.find(e=>e.role==='대표');if(ceo.visiting===m.room&&['회의 참관 중','회의 참관 이동 중'].includes(ceo.state)){ceo.state='자리로 이동 중';route(ceo,ceo.home);ceo.visiting=null;}log(s,`${getMeetingName(m)} 종료 · 업무로 복귀합니다.`);}
  }
}

export function businessTime(t){const minutes=9*60+Math.floor(t/2);return `${String(Math.floor(minutes/60)%24).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
export const PROJECT_TEMPLATES=[
 {id:1,name:'회사 홈페이지 개편',teams:[4,5,3,6]},
 {id:2,name:'신규 고객 서비스',teams:[0,4,9,6]},
 {id:3,name:'모바일 고객 포털 구축',teams:[0,4,5,10]},
 {id:4,name:'브랜드 리뉴얼 캠페인',teams:[4,5,6,0]},
 {id:5,name:'사내 업무 자동화',teams:[7,4,11,1]},
 {id:6,name:'고객 데이터 대시보드',teams:[0,4,5,3]},
];
function makeDailyProjects(s){
 const previous=new Set(s.projects.map(p=>p.id));
 const pool=PROJECT_TEMPLATES.filter(p=>!previous.has(p.id));
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(s.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 return pool.slice(0,2).map(p=>({...p,teams:[...p.teams],stage:0,progress:0,history:[]}));
}
function setupBusinessDay(s){
 const office=executiveOffice(s);office.priority=null;
 office.jobs.forEach(j=>{if(!j.done)j.started=false;});
 office.ledger.push({day:s.day,title:'일일 인건비·운영비',amount:-payroll(s)-80});
 s.visitors=[];s.clientMeetings=makeClientMeetings(s);
 s.interviews=Array.from({length:1+Math.min(2,Math.floor(s.random()*3))},(_,i)=>({id:`d${s.day}-i${i}`,name:['이지우','박수아','최민재'][i],dept:[3,5,9][i],at:100+i*180,status:'예정',experience:['웹 서비스 개발 3년','제품 디자인 2년','고객 제안 및 협업 4년'][i],skills:['React · TypeScript · 협업','Figma · UX 리서치','고객 관리 · 제안서'][i]}));
 scheduleRecruitment(s);
 s.projects=makeDailyProjects(s);
 for(const job of office.jobs.filter(j=>j.project&&!j.delivered))s.projects.push(job.project);
 s.deliveries=makeDeliveries(s);
 s.supplyJobs=makeSupplyJobs();
 s.events=[{name:'신입 오피스 투어',at:70,status:'예정',kind:'tour',routeVersion:3},
 {name:'함께하는 점심시간',at:420,status:'예정',kind:'lunch'},
 {name:'경영 전략 논의',at:620,status:'예정',kind:'strategy',venue:'strategy'},
 {name:'동료 생일 파티',at:800,status:'예정',kind:'party',venue:'project'},
 {name:'제품 출시 발표',at:1000,status:'예정',kind:'launch',venue:'project'}];
}
function tickBusiness(s,dt){
 const free=e=>e&&e.visible&&!e.stationary&&!e.assignment&&!e.pendingInterview&&!e.pendingClient&&!e.restroom&&!e.path.length&&!['회의 중','회의 대기','회의실로 이동 중','출근 중'].includes(e.state);
 for(const e of s.employees){e.energy=Math.max(15,Math.min(100,e.energy+dt*(e.state.includes('커피')?0.5:-0.012)));e.mood=e.energy<40?'휴식이 필요해요':'좋음';}
 tickInterviews(s);
 tickClientMeetings(s);
 tickDeliveries(s,free);
 tickRestrooms(s);
 tickStockroom(s,free);
 const coordinator=s.employees.find(e=>e.dept===7&&e.role==='팀장'&&free(e));
 if(coordinator){
  const bookings=[...s.schedule,...s.interviews,...s.clientMeetings];
  const booking=bookings.find(m=>m.allocatedBy==null&&!['done','완료','취소','cancelled'].includes(m.status));
  if(booking){booking.allocatedBy=coordinator.id;booking.allocatedAt=s.time;coordinator.state='회의·면접·외부 미팅 회의실 배정 확인 중';}
 }
 const review=s.interviews.find(m=>m.status==='예정');
 if(review){const reviewer=s.employees.find(e=>e.dept===1&&e.role==='팀원'&&free(e));if(reviewer)reviewer.state=`${review.name} 이력서 검토 중`;}
 for(const p of s.projects){if(p.stage>=p.teams.length)continue;const team=p.teams[p.stage];const workers=s.employees.filter(e=>e.dept===team&&free(e));p.progress=Math.min(100,p.progress+dt*workers.reduce((n,e)=>n+(e.bonusDay===s.day?1.15:1),0)*0.12*(s.office?.priority===p.id?1.25:1));workers.forEach(e=>e.state=`${p.name} · ${DEPTS[team].tasks[e.seat%DEPTS[team].tasks.length]}`);if(p.progress>=100){p.history.push({time:s.time,day:s.day,from:team,to:p.teams[p.stage+1]??null});p.stage++;p.progress=0;log(s,`${p.name} · ${DEPTS[team].name} 작업 완료${p.stage<p.teams.length?' → '+DEPTS[p.teams[p.stage]].name+' 인계':' · 출시 완료'}`);}}
 for(const event of s.events){
  if(event.kind==='lunch')continue;
  if(event.kind==='tour'){tickOfficeTour(s,event,free);continue;}
  const venue=event.venue==='strategy'&&DEPARTMENT_LAYOUT.some(bay=>bay.floor===2&&bay.x===6)?{...ACTIVITY_VENUES.strategy,spots:[[12,-9.5],[13,-9.5],[12,-5],[13,-5]]}:event.venue?ACTIVITY_VENUES[event.venue]:{name:'탕비실',floor:0,spots:pantrySpotsForFloor(0)};
  event.location=`${floorLevel(venue.floor)+1}층 ${venue.name}`;
  if(event.status==='예정'&&s.time>=event.at){
   if(event.venue&&s.events.some(other=>other!==event&&other.venue===event.venue&&['이동 중','진행 중'].includes(other.status)))continue;
   let pool=s.employees.filter(e=>free(e)&&(event.kind==='strategy'?['대표','팀장'].includes(e.role):true));
   if(event.kind==='strategy')pool.sort((a,b)=>(a.role==='대표'?-10:[2,6,4].indexOf(a.dept)<0?5:[2,6,4].indexOf(a.dept))-(b.role==='대표'?-10:[2,6,4].indexOf(b.dept)<0?5:[2,6,4].indexOf(b.dept)));
   if(pool.length<2){event.waitReason='참석자의 기존 일정이 끝나면 시작합니다.';continue;}
   event.status='이동 중';event.waitReason='';event.members=pool.slice(0,venue.spots.length).map(e=>e.id);
   event.members.forEach((id,i)=>{const e=s.employees.find(e=>e.id===id);e.assignment='event';e.state=`${event.name} · ${venue.name} 이동 중`;route(e,venue.spots[i],venue.floor);});log(s,`${event.name} · ${event.location}로 이동합니다.`);
  }
  if(event.status==='이동 중'&&event.members.every(id=>{const e=s.employees.find(e=>e.id===id);return !e.path.length&&e.floor===venue.floor;})){event.status='진행 중';event.started=s.time;event.members.forEach(id=>s.employees.find(e=>e.id===id).state=event.name+' 진행 중');}
  if(event.status==='진행 중'&&s.time-event.started>35){event.status='완료';event.members.forEach(id=>{const e=s.employees.find(e=>e.id===id);e.assignment=null;e.state='자리로 이동 중';route(e,e.home);});log(s,event.name+' 종료 · 업무 복귀');}
 }

}
export function executiveOffice(s){
 return s.office??={jobs:[],ledger:[],mail:[],requests:[],minutes:[],priority:null};
}
export function delegate(s,id,title,dept,kind='report'){
 const o=executiveOffice(s);
 if(o.jobs.some(j=>j.id===id))return;
 o.jobs.unshift({id,title,dept,kind,day:s.day,remaining:20});
 log(s,DEPTS[dept].name+' · '+title+' 요청 접수');
}
export function decide(s,r,action){
 const o=executiveOffice(s);
 if(r.status||!o.requests.includes(r))return;
 if(action==='승인'&&r.kind==='hire'&&occupied(s,r.target))return;
 r.status=action;
 if(action==='반려')return;
 const revision=action==='재협상';
 delegate(s,r.id+'-'+action,r.title+' · '+(revision?'조건 재협상':r.kind==='sale'?'계약서 작성':r.kind==='hire'?'입사 조건 안내':'비품 발주'),r.dept,revision?'revision':r.kind);
}
function runOffice(s,dt){
 const o=executiveOffice(s);
 function mail(title,body,tab){
  o.mail.unshift({title,body,tab,day:s.day,time:s.time});
  log(s,title);
 }
 function request(r){
  if(o.requests.some(x=>x.id===r.id))return;
  o.requests.unshift({...r,day:s.day,time:s.time});
  mail(r.title,r.detail,'approval');
 }
 if(!s.officeOpened){
  s.officeOpened=true;
  request({id:'equipment',title:'공용 비품 구매',detail:'경영지원팀 · 회의실 케이블과 사무용품 보충',amount:35,dept:7,kind:'buy'});
 }
 for(const m of s.interviews)if(m.status==='완료'&&!m.reviewed){
  m.reviewed=true;
  request({id:m.id,title:m.name+' 채용 검토',detail:DEPTS[m.dept].name+' · '+m.experience+' · '+m.skills,dept:1,kind:'hire',target:m.dept,candidate:m.name,salary:3200});
 }
 for(const m of [...s.schedule,...s.clientMeetings]){
  if(m.recorded||!(m.status==='done'||m.finishedAt!=null||m.status==='완료'))continue;
  m.recorded=true;
  const id=s.day+'-'+m.id;
  const people=m.company?s.employees.filter(e=>m.members.includes(e.id)):getMeetingMembers(s,m);
  o.minutes.unshift({id,day:s.day,title:m.company||getMeetingName(m),at:m.started,end:m.finishedAt??m.ended,people:people.map(e=>e.name).join(' · '),notes:m.company?[m.purpose,'연간 이용료 10% 할인 요청 · 도입 일정 확인 필요']:m.notes||[],dept:m.company?0:m.dept??4});
  const record=o.minutes[0];
  record.teams=m.company?[0]:m.departments??[m.dept];
  record.client=!!m.company;
  record.room=(floorLevel(m.floor)+1)+'층 '+meetingRoomName(m.floor,m.room);
  if(m.company)record.people+=' · '+s.visitors.filter(v=>m.visitors.includes(v.id)).map(v=>v.name).join(' · ');
  record.baseline=m.company?[]:s.projects.filter(p=>record.teams.includes(p.teams[p.stage])).map(p=>({id:p.id,name:p.name,stage:p.stage,progress:Math.floor(p.progress)}));
  if(!m.company)record.notes.unshift(reviewFor(record)[0]);
  record.notes.push('후속 조치 · '+DEPTS[record.dept].name+' 팀장 '+(m.company?'견적 확정 및 도입 일정 조율':'진행 현황 확인 후 대표에게 보고'));
  mail(record.title+' · 회의 결과',[businessTime(record.at)+' – '+businessTime(record.end),'참석 · '+record.people,...record.notes].join('\n'),'minutes');
  if(m.company)request({id,title:m.company+' 도입 계약',detail:'연간 선결제 · 정가 2,400만 원에서 10% 할인 요청. 재협상 시 5% 할인으로 재제안합니다.',amount:2160,dept:0,kind:'sale'});
 }
 for(const j of o.jobs){
  if(j.project&&!j.delivered){
   j.project=s.projects.find(p=>p.id===j.project.id)??j.project;
   if(j.project.stage>=j.project.teams.length){
    j.delivered=true;
    o.ledger.push({day:s.day,title:j.project.name,amount:j.amount});
    mail('납품 완료 · '+j.project.name,j.amount+'만 원 입금','finance');
   }
  }
  if(j.done)continue;
  const e=s.employees.find(e=>j.target!=null?e.id===j.target:e.dept===j.dept&&e.role==='팀장');
  const ceo=s.employees.find(p=>p.role==='대표');
  if(!e||!e.visible||e.path.length||e.elevatorRide||e.restroom)continue;
  const key='office-'+j.id;
  if(e.assignment!==key){
   if(e.assignment||e.pendingClient||e.pendingInterview||e.floor!==e.homeFloor||['회의 중','회의 대기','회의실로 이동 중','출근 중'].includes(e.state))continue;
   if(j.kind==='call'&&(!ceo.visible||ceo.path.length||ceo.floor!==2||ceo.assignment||ceo.pendingInterview||ceo.restroom||ceo.meetingKind||Math.hypot(ceo.pos[0]-CEO_HOME[0],ceo.pos[1]-CEO_HOME[1])>.2))continue;
   e.assignment=key;
   if(j.kind==='call'){e.state='대표실로 이동 중';ceo.assignment=key;route(e,[CEO_HOME[0]-1.1,7.3],2);continue;}
  }
  e.state=j.kind==='call'?'대표실 면담 중':j.title+' 중';
  j.remaining-=dt;
  if(j.remaining>0)continue;
  if(ceo.assignment===key)ceo.assignment=null;
  j.done=true;e.assignment=null;e.state='자리로 이동 중';route(e,e.home);
  const r=o.requests.find(r=>j.id===r.id+'-'+r.status);
  if(j.kind==='hire'&&r)r.ready=true;
  if(j.kind==='sale'){
   j.amount=r.amount;
   j.project={id:j.id,name:r.title,teams:[4,3,9,11,5],stage:0,progress:0,history:[]};
   s.projects.push(j.project);
  }
  if(j.kind==='revision')request({...r,id:r.id+'-new',status:null,amount:2280,detail:'고객사가 5% 할인 조건에 동의했습니다. 최종 승인 요청'});
  if(j.kind==='buy'){
   o.ledger.push({day:s.day,title:r.title,amount:-r.amount});
   s.deliveries.push({id:'order-'+s.day,kind:'parcel',name:'공용 비품 배송',at:s.time+30,count:3,status:'예정'});
  }
  const minutes=o.minutes.find(m=>m.id===j.id);
  if(j.kind==='report'&&minutes){
   j.report=followUpReport(s,minutes,e);
   mail(j.title+'서 · '+e.name,j.report.summary,'minutes');
   o.mail[0].reportId=j.id;
   continue;
  }
  mail(e.name+' '+e.role+' · '+j.title+' 완료',j.project?'프로젝트를 시작했습니다. 납품 후 매출에 반영됩니다.':j.kind==='report'?DEPTS[j.dept].name+' 진행 업무 · '+(s.projects.filter(p=>p.teams[p.stage]===j.dept).map(p=>p.name+' '+Math.floor(p.progress)+'%').join(', ')||'현재 대기 중인 프로젝트 없음'):DEPTS[e.dept].name+' · '+e.name+'\n'+j.title+' · '+(r?.detail??'대표실 대면 면담 완료')+(j.kind==='hire'?' · 다음 출근일 배치 예정':''),j.project?'projects':'mail');
 }
}
function followUpReport(s,m,author){
 const o=s.office, teams=m.teams??[m.dept];
 const requests=o.requests.filter(r=>m.client?(r.id===m.id||r.id===m.id+'-new'):teams.includes(r.dept)&&!r.status);
 const pending=requests.filter(r=>!r.status);
 const lead=d=>s.employees.find(p=>p.dept===d&&p.role==='팀장')?.name??'담당자 미정';
 const [subject,analysis,risk,plan,recommendation]=reviewFor(m);
 const progress=[],actions=[];
 const contract=m.client?requests[0]:null;
 const resolved=contract&&['승인','반려'].includes(contract.status);
 const conclusion=resolved?contract.status==='승인'?'승인 금액 '+contract.amount.toLocaleString('ko-KR')+'만 원으로 계약을 진행합니다.':'기존 견적은 반려되어 발송을 중단합니다.':contract?.status==='재협상'?'5% 할인 조건으로 재협상 중이며 고객사 회신 후 최종 결재를 요청합니다.':recommendation;
 if(!resolved)actions.push('DAY '+(s.day+1)+' · '+author.name+' 팀장 — '+plan);

 for(const before of m.baseline??[]){
  const p=s.projects.find(p=>p.id===before.id&&p.name===before.name&&s.day===m.day);
  if(!p){progress.push(before.name+' · 회의 당시 '+before.progress+'%. 당일 기록 종료로 현재 단계 확인 필요.');continue;}
  const d=p.teams[p.stage];
  const delta=Math.floor(p.progress)-before.progress;
  const state=d==null?'전체 단계 완료':p.stage!==before.stage?DEPTS[d].name+' 인계 완료, 현 단계 '+Math.floor(p.progress)+'%':before.progress+'% → '+Math.floor(p.progress)+'% ('+(delta?'+'+delta+'%p':'변동 없음')+')';
  progress.push(p.name+' · '+state);
  if(d!=null)actions.push(lead(d)+' · '+p.name+' 작업 검수 후 '+(p.teams[p.stage+1]!=null?DEPTS[p.teams[p.stage+1]].name+'에 인계':'최종 납품 확인'));
 }
 if(m.client){
  for(const r of requests)progress.push(r.title+' · '+r.amount.toLocaleString('ko-KR')+'만 원 · '+(r.status||'결재 대기'));
  const decision=requests[0]?.status;
  actions.push(author.name+' · '+(!decision?'대표 결재 전까지 최종 견적 발송 보류':decision==='승인'?'계약서 작성 및 고객사 도입 일정 확인':decision==='반려'?'할인 견적 보류 및 대안 검토':'5% 할인 조건에 대한 고객사 회신 확인'));
 }
 const summary=subject+' · '+(resolved?conclusion:analysis.split('. ')[0]+'.');
 const approvals=pending.map(r=>r.title+' · '+r.detail);
 const agenda=m.client?m.notes.slice(0,1):[subject];
 return {version:2,title:m.title+' 후속 보고서',author:DEPTS[author.dept].name+' '+author.name+' 팀장',issued:'DAY '+s.day+' '+businessTime(s.time),summary,
 sections:[['회의 개요',['DAY '+m.day+' '+businessTime(m.at)+' – '+businessTime(m.end)+' · '+(m.room??'회의실'),m.people,...agenda]],
 ['성과 및 진행 현황',[resolved?analysis:analysis.slice(analysis.indexOf('. ')+2),...progress]],
 ['사업 위험',[risk]],['실행 계획',actions],['대표 결정 사항',[conclusion,...approvals]]]};
}
function meetingNotes(s,m){
 const teams=m.kind==='team'?[m.dept]:m.departments;
 const notes=s.projects.filter(p=>teams.includes(p.teams[p.stage])).map(p=>{
  const next=p.teams[p.stage+1];
  return `${p.name} · ${Math.floor(p.progress)}% 진행. ${next==null?'출시 전 최종 점검':DEPTS[next].name+' 인계 준비'}`;
 });
 if(teams.includes(0))for(const client of s.clientMeetings)notes.push(`${client.company} · ${client.purpose} (${client.status})`);
 if(!notes.length)notes.push(`후속 업무 · ${DEPTS[teams[0]].tasks[0]} 진행 상황 확인`);
 return notes;
}
function makeClientMeetings(s){
 const staff=s.employees.filter(e=>e.dept===0&&e.role==='팀원').map(e=>e.id);
 for(let i=staff.length-1;i>0;i--){const j=Math.floor(s.random()*(i+1));[staff[i],staff[j]]=[staff[j],staff[i]];}
 const clients=[['한빛테크','신규 서비스 도입 및 견적 상담'],['라온물류','배송 관제 시스템 연동 범위 협의'],['모아금융','사내 승인 절차와 접근 권한 검토'],['온유리테일','전국 매장 통합 관리 시범 운영'],['다솜교육','학습 데이터 분석 서비스 도입']];
 const count=s.random()<.5?1:2;
 if(count===2)for(const m of s.schedule)if(m.at>=720)m.at+=120;
 return Array.from({length:count},(_,i)=>{
  const [company,purpose]=clients.splice(Math.floor(s.random()*clients.length),1)[0];
  return {id:'client-'+s.day+'-'+i,company,purpose,at:600+i*120,floor:0,room:1,status:'예정',members:[s.employees.find(e=>e.dept===0&&e.role==='팀장').id,...staff.slice(0,2)],visitors:[]};
 });
}
function tickClientMeetings(s){
 const canJoin=(e,m)=>e&&e.visible&&(!e.assignment||e.assignment===m.id)&&!e.pendingInterview&&!e.restroom&&!['출근 대기','출근 중','퇴근 중'].includes(e.state)&&!s.schedule.some(meeting=>['gathering','active'].includes(meeting.status)&&getMeetingMembers(s,meeting).includes(e));
 for(const m of s.clientMeetings){
  if(m.status==='예정'&&s.lunch?.status==='done'&&s.time>=m.at-30&&!s.clientMeetings.some(x=>x.at<m.at&&x.status!=='완료')){
   m.visitors=['김태현','윤서진','박준영'].map((name,i)=>{const id=200+3*s.clientMeetings.indexOf(m)+i,appearance={...appearanceFor(id),top:['#34404c','#424652','#283641'][i],trousers:'#303b46',style:i,accessory:1};const v={id,name,company:m.company,dept:9,seat:i,role:'외부 기업',suited:true,floor:0,homeFloor:0,home:[...ENTRY],appearance,pos:[...ENTRY],visible:true,path:[],assignment:m.id,state:'라운지로 이동 중'};s.visitors.push(v);route(v,LOBBY.loungeSpots[i],0);return id;});
   m.status='라운지 입장 중';m.waitReason='방문객들이 라운지로 이동하고 있습니다.';log(s,`${m.company} 방문객 3명이 입장해 라운지로 이동합니다.`);
  }
  const visitors=m.visitors.map(id=>s.visitors.find(e=>e.id===id)),members=m.members.map(id=>s.employees.find(e=>e.id===id));
  const desk=s.employees.find(e=>e.stationary&&!e.cafeteria&&!e.cafe);
  if(m.status==='라운지 입장 중'&&visitors.every(v=>v&&!v.path.length)){m.status='안내 담당 마중 대기';visitors.forEach(v=>v.state='라운지에서 대기 중');}
  if(m.status==='안내 담당 마중 대기'){
   if(!desk?.visible||desk.path.length||desk.assignment||s.time<(desk.contactUntil||0)){m.waitReason='안내 담당이 기존 응대를 마치면 라운지로 찾아갑니다.';continue;}
   m.receptionist=desk.id;desk.assignment=m.id;desk.state=`${m.company} 방문 목적 확인하러 이동 중`;route(desk,LOBBY.welcome,0);m.status='안내 담당 이동 중';m.waitReason='서지은 안내 담당이 라운지로 마중 나갑니다.';
  }
  if(m.status==='안내 담당 이동 중'&&!desk.path.length){m.status='방문 목적 확인 중';m.askedAt=s.time;desk.state='어떤 일로 방문하셨나요?';visitors.forEach(v=>v.state='방문 목적 설명 중');m.waitReason=`${m.company} · ${m.purpose}`;log(s,`서지은 안내 담당이 라운지에서 ${m.company} 방문 목적을 확인합니다.`);}
  if(m.status==='방문 목적 확인 중'&&s.time-m.askedAt>=5){m.status='데스크 복귀 중';desk.state='방문 목적 확인 후 데스크 복귀 중';route(desk,LOBBY.staff,0);visitors.forEach(v=>v.state='영업 담당자 기다리는 중');m.waitReason='안내 담당이 데스크로 돌아가 영업팀에 연락합니다.';}
  if(m.status==='데스크 복귀 중'&&!desk.path.length){m.status='영업팀 연락 중';m.notifiedAt=s.time;desk.state=`${m.company} · 영업팀에 방문 목적 전달 중`;desk.contactUntil=s.time+4;m.waitReason=`영업팀에 ${m.purpose} 내용을 전달하고 있습니다.`;log(s,`서지은 안내 담당이 데스크에서 영업팀에 ${m.company} 방문 목적을 전달합니다.`);}
  if(m.status==='영업팀 연락 중'&&s.time-m.notifiedAt>=4){
   desk.assignment=null;desk.state='방문객 응대 대기';m.host=m.members[1];m.status='영업 담당자 마중 대기';members.forEach(e=>e.pendingClient=m.id);
  }
  const host=s.employees.find(e=>e.id===m.host);
  if(m.status==='영업 담당자 마중 대기'){
   if(!canJoin(host,m)){m.waitReason='영업 담당자의 기존 일정 종료 후 마중 나옵니다.';continue;}
   host.assignment=m.id;host.pendingClient=null;host.state=`${m.company} 방문객 마중`;route(host,LOBBY.welcome,0);m.status='영업 담당자 이동 중';m.waitReason=`${host.name} 영업 담당자가 라운지로 이동 중입니다.`;
  }
  if(m.status==='영업 담당자 이동 중'&&!host.path.length){m.status='영업 담당자 인사 중';m.hostGreetedAt=s.time;host.state=`${m.company} 방문객 인사 및 안내`;visitors.forEach(v=>v.state='영업 담당자와 인사 중');m.waitReason=`${host.name} 담당자가 방문객을 맞이하고 있습니다.`;}
  if(m.status==='영업 담당자 인사 중'&&s.time-m.hostGreetedAt>=4){
   const roomBusy=s.schedule.some(meeting=>meeting.floor===m.floor&&meeting.room===m.room&&['gathering','active'].includes(meeting.status));
   if(roomBusy||!members.every(e=>canJoin(e,m))){m.waitReason=roomBusy?'담당자와 함께 회의실 B 사용 종료를 기다립니다.':'담당자와 함께 나머지 영업팀 참석자를 기다립니다.';continue;}
   m.status='이동 중';m.waitReason=`${host.name} 담당자가 회의실 B로 안내합니다.`;
   members.forEach((e,i)=>{e.assignment=m.id;e.pendingClient=null;e.meetingSeat=[4,0,2][i];e.state=e.id===m.host?'외부 방문객 회의실 안내 중':'외부 미팅실로 이동 중';route(e,ROOM_SEATS[m.room][e.meetingSeat],0);});
   visitors.forEach((e,i)=>{e.meetingSeat=[1,3,5][i];e.state='영업 담당자를 따라 회의실 이동 중';e.path=[[e.pos[0],LOBBY.welcome[1]],[...LOBBY.welcome],...planRoute(LOBBY.welcome,ROOM_SEATS[m.room][e.meetingSeat],0)];});
   log(s,`${host.name} 담당자가 ${m.company} 방문객 3명을 회의실 B로 안내합니다.`);
  }
  if(m.status==='이동 중'&&[...members,...visitors].every(e=>e&&!e.path.length)){[...members,...visitors].forEach(e=>e.state='외부 미팅 대기');m.waitReason='모두 입실했습니다. 예약 시간과 이전 회의 간격에 맞춰 시작합니다.';}
  if(m.status==='이동 중'&&s.time>=m.at&&s.time>=Math.max(-120,...[...s.schedule,...s.clientMeetings].filter(x=>x!==m&&x.floor===m.floor&&x.started!=null).map(x=>x.started))+120&&[...members,...visitors].every(e=>e&&!e.path.length&&e.floor===0)){m.status='미팅 중';m.waitReason='';m.started=s.time;[...members,...visitors].forEach(e=>e.state='외부 미팅 중');log(s,`${m.company} 3명 · 영업팀 3명 미팅 시작`);}
  if(m.status==='미팅 중'&&s.time-m.started>=40){m.finishedAt=s.time;m.status='퇴장 중';members.forEach(e=>{e.assignment=null;e.pendingClient=null;e.meetingSeat=null;e.state='자리로 이동 중';route(e,e.home);});visitors.forEach(v=>{v.state='퇴장 중';route(v,ENTRY,0);});log(s,`${m.company} 미팅을 마치고 방문객을 배웅합니다.`);}
  if(m.status==='퇴장 중'&&visitors.every(v=>!v.visible)){m.status='완료';m.ended=s.time;}
 }
}
function sendTourToStop(s,event){
 const stop=TOUR_STOPS[event.step];event.currentStop=stop.name;event.totalStops=TOUR_STOPS.length;event.arrivedAt=null;
 event.members.forEach((id,index)=>{const e=s.employees.find(person=>person.id===id);e.state=`오피스 투어 · ${stop.name} 이동 중`;route(e,[stop.position[0]+index*.6,stop.position[1]],stop.floor);});
}
function tickOfficeTour(s,event,free){
 if(event.status==='예정'&&s.time>=event.at){
  const guide=s.employees.find(e=>e.dept===1&&e.role==='팀원'&&free(e));
  const newcomer=s.employees.find(e=>e.role==='팀원'&&e.dept!==1&&free(e));
  if(!guide||!newcomer){event.waitReason='안내 담당자와 참여 직원의 기존 일정이 끝나면 시작합니다.';return;}
  event.status='진행 중';event.started=s.time;event.members=[guide.id,newcomer.id];event.guide=guide.id;event.step=0;event.waitReason='';event.routeVersion=3;
  event.members.forEach(id=>s.employees.find(e=>e.id===id).assignment='event');sendTourToStop(s,event);log(s,`${guide.name} 안내로 1층부터 4층까지 오피스 투어를 시작합니다.`);
 }
 if(event.status!=='진행 중')return;
 const stop=TOUR_STOPS[event.step],members=event.members.map(id=>s.employees.find(e=>e.id===id));
 if(!stop)return;
 if(members.every(e=>e&&!e.path.length&&e.floor===stop.floor)){
  if(event.arrivedAt==null){event.arrivedAt=s.time;members.forEach(e=>e.state=`오피스 투어 · ${stop.name} 둘러보는 중`);log(s,`오피스 투어 · ${stop.name}에 도착했습니다.`);}
  if(s.time-event.arrivedAt>=8){event.step++;
   if(event.step<TOUR_STOPS.length)sendTourToStop(s,event);
   else{event.status='완료';event.ended=s.time;event.currentStop='1~4층 전체 투어 완료';members.forEach(e=>{e.assignment=null;e.state='자리로 이동 중';route(e,e.home,e.homeFloor);});log(s,'1층·2층·3층·4층 오피스 투어를 마치고 각자 자리로 복귀합니다.');}
  }
 }
}
function tickRestrooms(s){
 for(const e of s.employees){
  if(!e.visible||e.stationary)continue;
  if(e.restroomAt==null)e.restroomAt=s.time+300+(e.id%9)*19;
  if(!e.restroom){
   if(s.time<e.restroomAt||e.path.length||e.assignment||e.pendingInterview||e.pendingClient||['회의 중','회의 대기','회의실로 이동 중','출근 중','출근 대기','퇴근 중'].includes(e.state))continue;
   const roomIndex=e.restroomPreference??e.id%2;
   const occupied=s.employees.filter(other=>other.restroom?.floor===e.floor&&other.restroom.room===roomIndex).map(other=>other.restroom.slot);
   const slot=[0,1].find(index=>!occupied.includes(index));
   if(slot==null){e.restroomAt=s.time+10;continue;}
   e.restroom={floor:e.floor,room:roomIndex,slot,phase:'walking'};e.state='화장실로 이동 중';
   const room=RESTROOMS[roomIndex];route(e,[room.x+1.65,room.z],e.floor);
  }
  const visit=e.restroom,room=RESTROOMS[visit.room];
  if(visit.phase==='walking'&&!e.path.length){visit.phase='using';visit.until=s.time+12+s.random()*10;e.state='화장실 이용 중';e.pos=[room.x-.8,room.z+(visit.slot===0?-.92:.92)];}
  if(visit.phase==='using'&&s.time>=visit.until){visit.phase='to-sink';e.state='손 씻으러 이동 중';route(e,[room.x+.9,room.z-1.35],visit.floor);}
  if(visit.phase==='to-sink'&&!e.path.length){visit.phase='washing';visit.until=s.time+3.5;e.state='손 씻는 중';}
  if(visit.phase==='washing'&&s.time>=visit.until){e.restroom=null;e.restroomAt=s.time+600+s.random()*360;e.state='자리로 이동 중';route(e,e.home,e.homeFloor);}
 }
}
function tickInterviews(s){
 const ongoingMeeting=e=>s.schedule.some(m=>['gathering','active'].includes(m.status)&&getMeetingMembers(s,m).some(member=>member.id===e.id));
 const available=e=>e&&e.visible&&!e.restroom&&!e.assignment&&!ongoingMeeting(e)&&!['출근 대기','출근 중','퇴근 중'].includes(e.state);
 const panel=m=>[s.employees.find(e=>e.role==='대표'),s.employees.find(e=>e.dept===1&&e.role==='팀장'),s.employees.find(e=>e.dept===(m.dept===1?7:m.dept)&&e.role==='팀장')];
 for(const m of s.interviews){
  if(m.status==='예정'&&s.time>=m.at){const v={id:100+s.interviews.indexOf(m),name:m.name,dept:m.dept,seat:0,role:'지원자',floor:0,homeFloor:0,home:[...ENTRY],appearance:appearanceFor(100+s.interviews.indexOf(m)),pos:[...ENTRY],visible:true,path:planRoute(ENTRY,LOBBY.waiting,0),state:'안내 데스크로 이동 중'};s.visitors.push(v);m.visitor=v.id;m.status='입장 중';log(s,`${m.name} 지원자가 면접을 위해 도착했습니다.`);}
  const v=s.visitors.find(e=>e.id===m.visitor);
  if(!v)continue;
  if(m.status==='입장 중'&&!v.path.length){m.status='방문객 도착';v.state='안내 데스크 대기';}
  if(m.status==='방문객 도착'&&m.notifiedAt==null){
   const receptionist=s.employees.find(e=>e.stationary&&!e.cafeteria&&!e.cafe&&e.visible&&!e.assignment);
   if(!receptionist||receptionist.path.length){m.waitReason='안내 직원이 데스크에 도착하는 중입니다.';continue;}
   m.notifiedAt=s.time;m.receptionist=receptionist.id;receptionist.state=`${m.name} 방문 · 인사팀에 연락 중`;receptionist.contactUntil=s.time+4;v.state='방문 접수 · 인사팀 연락 중';log(s,`${receptionist.name} 안내 담당이 ${m.name} 도착을 인사팀에 알렸습니다.`);
  }
  if(m.status==='방문객 도착'){
   if(s.time-m.notifiedAt<4){m.waitReason='안내 데스크에서 인사팀에 도착 연락 중입니다.';continue;}
   const ahead=s.interviews.find(x=>!['예정','입장 중','완료','취소','퇴장 중'].includes(x.status));
   if(ahead!==m){m.waitReason='앞선 지원자 면접을 기다리고 있습니다.';continue;}
   const escort=s.employees.filter(e=>e.dept===1&&e.role==='팀원'&&available(e)).sort((a,b)=>Math.hypot(a.pos[0]-v.pos[0],a.pos[1]-v.pos[1])-Math.hypot(b.pos[0]-v.pos[0],b.pos[1]-v.pos[1]))[0];
   if(!escort){m.waitReason='인사팀 회의 종료 후 안내 직원이 마중 나옵니다.';continue;}
   m.members=panel(m).map(e=>e.id);m.members.forEach(id=>s.employees.find(e=>e.id===id).pendingInterview=m.id);
   m.escort=escort.id;m.status='안내 중';m.waitReason='인사팀 직원이 로비로 이동 중입니다.';escort.assignment=m.id;escort.state=`${m.name} 지원자 마중`;route(escort,v.pos,0);log(s,`${escort.name} 직원이 ${m.name} 지원자를 안내하러 갑니다.`);
  }
  const escort=s.employees.find(e=>e.id===m.escort);
  if(m.status==='안내 중'&&escort&&!escort.path.length){
   const roomBusy=s.schedule.some(x=>x.floor===0&&x.room===0&&['gathering','active'].includes(x.status));
   if(roomBusy){escort.state='지원자와 면접실 배정 대기';v.state='인사팀과 면접실 대기';m.waitReason='회의실 A의 기존 회의가 끝나면 입실합니다.';continue;}
   m.status='면접 준비';m.waitReason='지원자를 안내하고 면접관을 호출하고 있습니다.';escort.state='지원자 면접실 안내 중';v.state='인사팀 안내로 이동 중';v.meetingSeat=3;route(escort,ROOM_SEATS[0][4],0);route(v,ROOM_SEATS[0][3],0);
  }
  if(m.status==='면접 준비'){
   for(const [i,id] of m.members.entries()){const e=s.employees.find(person=>person.id===id);if(e.assignment===m.id)continue;if(available(e)){e.pendingInterview=null;e.assignment=m.id;e.state='면접실로 이동 중';e.meetingSeat=i;route(e,ROOM_SEATS[0][i],0);}}
   const members=m.members.map(id=>s.employees.find(e=>e.id===id));
   const waiting=members.filter(e=>e.assignment!==m.id);
   m.waitReason=waiting.length?`${waiting.map(e=>e.name).join(' · ')} 기존 일정 종료 후 합류 예정`:'지원자와 면접관이 면접실로 이동 중입니다.';
   if((s.time<374||s.lunch?.status==='done')&&v.path.length===0&&escort&&!escort.path.length&&members.every(e=>e.assignment===m.id&&!e.path.length&&e.floor===0)){m.status='면접 중';m.waitReason='';m.started=s.time;v.state='면접 중';members.forEach(e=>e.state='면접 중');escort.assignment=null;escort.state='자리로 이동 중';route(escort,escort.home);log(s,`${m.name} 면접 시작 · 대표, 인사팀장, ${DEPTS[m.dept].name} 팀장 참석`);}
  }
  if(m.status==='면접 중'&&s.time-m.started>=35){m.status='퇴장 중';v.state='퇴장 중';route(v,ENTRY,0);m.members.forEach(id=>{const e=s.employees.find(person=>person.id===id);e.assignment=null;e.pendingInterview=null;e.state='자리로 이동 중';e.meetingSeat=null;route(e,e.home,e.role==='대표'?2:e.homeFloor);});log(s,`${m.name} 면접 종료 · 검토 결과 기록 완료`);}
  if(m.status==='퇴장 중'&&!v.visible){m.status='완료';m.result='면접 완료 · 채용 검토 대기';}
 }
}

export function saveSimulation(s,storage=globalThis.localStorage){
 storage.setItem('little-office-v2',JSON.stringify({...s,workflowVersion:8,layoutVersion:24,cafeLayoutVersion:5,cafeteriaLayoutVersion:1,random:undefined,followId:null,buildingOverview:false}));
}
export function loadSimulation(storage){
 try{
  storage=storage??globalThis.localStorage;
  const data=JSON.parse(storage.getItem('little-office-v2'));
  if(!data||!['idle','working','leaving'].includes(data.mode)||!Array.isArray(data.employees)||data.employees.length<1||!Array.isArray(data.schedule)||!Array.isArray(data.interviews)||!Array.isArray(data.events)||!Number.isFinite(data.time))return null;
  const fresh=createSimulation(),s={...fresh,...data,random:Math.random,followId:null,buildingOverview:false};
  for(const r of s.office?.requests??[]){
   if(r.kind!=='hire'||r.target!=null)continue;
   const m=s.interviews.find(m=>m.id===r.id);
   r.target=m?.dept??DEPTS.findIndex(d=>r.detail?.startsWith(d.name+' ·'));
   r.candidate=m?.name??r.title.replace(' 채용 검토','');
   r.ready=s.office.jobs.some(j=>j.id===r.id+'-승인'&&j.done);
  }
  s.employees=fresh.employees.filter(e=>!s.office?.departed?.includes(e.id)).map(canonical=>{
   const saved=data.employees.find(e=>e.id===canonical.id);
   if(!saved&&canonical.cafe)return {...canonical,visible:false,state:'교대 출근 대기'};
   if(!saved){
    const state=canonical.stationary?'방문객 응대 대기':'업무 준비 중';
    return {...canonical,visible:s.mode==='working',floor:canonical.homeFloor,pos:[...canonical.home],state:s.mode==='working'?state:'퇴근'};
   }
   return {...canonical,...saved,...(canonical.dept!==saved.dept||canonical.role==='팀장'?{seat:canonical.seat,role:canonical.role}:{}),name:!saved.name||/[?�]/.test(saved.name)?canonical.name:saved.name,home:[...canonical.home],facing:canonical.facing,homeFloor:canonical.homeFloor,dept:canonical.dept,stationary:!!canonical.stationary,cafeteria:!!canonical.cafeteria,cafe:!!canonical.cafe,shiftStart:canonical.shiftStart,shiftEnd:canonical.shiftEnd,barSlot:canonical.barSlot,duties:canonical.duties,appearance:canonical.cafeteria||canonical.cafe?canonical.appearance:saved.appearance,path:Array.isArray(saved.path)?saved.path:[]};
  });
  for(const e of s.employees)if(e.dept>=0&&e.role==='팀장')assignDesk(e,4);
  for(const saved of data.employees.filter(e=>e.newHire&&DEPTS[e.dept]&&e.id>=5000)){
   const e={...saved};
   const seat=vacancy(s,e.dept);
   if(seat>=0){
    const free=!s.employees.some(p=>p.dept===e.dept&&p.seat===e.seat);
    assignDesk(e,e.seat<5&&free?e.seat:seat);
   }
   s.employees.push(e);
  }
  s.basementDeliveries=Array.isArray(data.basementDeliveries)?data.basementDeliveries:makeBasementDeliveries(s.time);
  s.deliveries=Array.isArray(data.deliveries)?data.deliveries:makeDeliveries(s);
  const employeeIds=new Set(s.employees.map(e=>e.id));
  const removedStaff=new Set(data.employees.filter(e=>e.dept>=0&&!employeeIds.has(e.id)).map(e=>e.id));
  if(removedStaff.size){
   if(s.lunch?.queue)s.lunch.queue=s.lunch.queue.filter(id=>!removedStaff.has(id));
   for(const lift of s.elevators??[])lift.passengers=lift.passengers.filter(id=>!removedStaff.has(id));
   for(const event of s.events)if(event.members)event.members=event.members.filter(id=>!removedStaff.has(id));
   for(const delivery of s.deliveries){
    if(delivery.kind!=='parcel'||!delivery.packages||['완료','취소'].includes(delivery.status))continue;
    const recipients=new Set(delivery.packages.map(pack=>pack.recipient));
    for(const pack of delivery.packages.filter(p=>p.status!=='완료'&&removedStaff.has(p.recipient))){
     const replacement=s.employees.find(e=>e.dept>=0&&e.dept!==7&&!recipients.has(e.id));
     if(!replacement)continue;
     recipients.add(replacement.id);pack.recipient=replacement.id;
    }
   }
  }
  s.visitors=Array.isArray(data.visitors)?data.visitors:[];s.projects=Array.isArray(data.projects)?data.projects:[];s.logs=Array.isArray(data.logs)?data.logs.filter(log=>!/[?�]/.test(log.message)):[];
  s.clientMeetings=Array.isArray(data.clientMeetings)?data.clientMeetings:makeClientMeetings(s);
  for(const m of s.clientMeetings){
   if(m.status==='예정'&&m.at===360)m.at=600;
   m.purpose=m.purpose||'신규 서비스 도입 및 견적 상담';m.visitors=m.visitors||[];
   if((data.workflowVersion??0)<6&&!['예정','완료','취소','퇴장 중','미팅 중'].includes(m.status)){
    for(const e of s.employees)if(e.assignment===m.id||e.pendingClient===m.id){e.assignment=null;e.pendingClient=null;e.state='자리로 이동 중';route(e,e.home,e.homeFloor);}
    m.status='라운지 입장 중';m.host=null;m.notifiedAt=null;m.askedAt=null;
    m.visitors.forEach((id,i)=>{const v=s.visitors.find(person=>person.id===id);if(v){v.visible=true;v.floor=0;v.pos=[...LOBBY.loungeSpots[i]];v.path=[];v.assignment=m.id;v.state='라운지에서 대기 중';}});
   }
  }
  if((data.workflowVersion??0)<5){
   s.schedule.forEach((m,i)=>{m.at=120*(i+1+(i>=2?1:0));m.round=i;});
   s.events.forEach(event=>{if(['party','launch'].includes(event.kind))event.venue='project';});
   for(const event of [{name:'경영 전략 논의',at:620,kind:'strategy',venue:'strategy'},{name:'제품 출시 발표',at:1000,kind:'launch',venue:'project'}])if(!s.events.some(existing=>existing.kind===event.kind))s.events.push({...event,status:'예정'});
  }
  if((data.workflowVersion??0)<6)for(const e of [...s.employees,...s.visitors]){
   if(e.path?.length){const target=e.path.at(-1).slice(0,2),floor=[...e.path].reverse().find(point=>point.length===3)?.[2]??e.floor;route(e,['퇴근 중','퇴장 중'].includes(e.state)?ENTRY:target,floor);}
  }
  const removedWorkshops=s.events.filter(event=>event.kind==='collaboration'||event.venue==='collaboration');
  for(const event of removedWorkshops.filter(event=>['이동 중','진행 중'].includes(event.status))){
   for(const id of event.members??[]){const e=s.employees.find(person=>person.id===id);if(e?.assignment==='event'){e.assignment=null;e.state='자리로 이동 중';route(e,e.home,e.homeFloor);}}
  }
  s.events=s.events.filter(event=>!removedWorkshops.includes(event));
  s.logs=s.logs.filter(entry=>!entry.message.includes('제품 협업 워크숍')&&!entry.message.includes('COLLABORATION'));
  for(const event of s.events){if(event.kind==='tour'&&event.routeVersion!==3){if(event.status==='진행 중')for(const id of event.members||[]){const e=s.employees.find(person=>person.id===id);if(e?.assignment==='event'){e.assignment=null;e.state='자리로 이동 중';route(e,e.home,e.homeFloor);}}if(!['완료','취소'].includes(event.status))event.status='예정';event.routeVersion=3;event.members=[];event.step=0;event.arrivedAt=null;}}
  if(s.mode==='working'&&!s.schedule.some(m=>m.dept===7)){
   const leadership=s.schedule.find(m=>m.kind==='leadership');
   if(leadership?.status==='waiting'){
    s.schedule.splice(s.schedule.indexOf(leadership),0,{id:'team-7',kind:'team',dept:7,room:0,floor:0,round:7,at:Math.max(s.time+60,leadership.at),status:'waiting',started:null,ended:null});
    leadership.round=8;leadership.at=Math.max(s.time+180,leadership.at+120);
   }
  }
  if((data.workflowVersion??0)<8){
   const desk=s.employees.find(e=>e.stationary&&!e.cafeteria&&!e.cafe);
   const delivery=s.deliveries.find(d=>d.id===desk.assignment);
   if(delivery&&s.mode==='working'){
    desk.path=[];desk.state='배송 응대 후 데스크 복귀 중';route(desk,LOBBY.staff,0);
    if(['수령 확인 중','도장 확인 중'].includes(delivery.status)){delivery.status='수령 확인 중';delivery.stampedAt=null;}
   }
  }
  if(s.mode==='working')for(const e of s.employees){
   const delivery=s.deliveries.find(d=>d.id===e.assignment&&d.kind==='supplies'&&d.status==='배달 중');
   if(e.carrying==='영수증'&&delivery){
    const destination=e.path.at(-1)?.slice(0,2)??e.pos;
    if(Math.hypot(destination[0]-receiptDestination(s,delivery)[0],destination[1]-receiptDestination(s,delivery)[1])>.1){
     route(e,receiptDestination(s,delivery),2);if(delivery.arrivals)delete delivery.arrivals[e.id];
    }
   }
  }
  if(s.mode==='working')for(const d of s.deliveries.filter(d=>d.kind==='parcel')){
   if(d.status==='완료'&&!d.members?.length&&d.packages?.length){
    d.status='경영지원팀 호출 중';d.notifiedAt=s.time-4;d.ended=null;
    d.receivedCount=d.packages.length;
    for(const pack of d.packages){pack.status='대기';delete pack.deliveredAt;}
   }
   if(d.status!=='배달 중')continue;
   d.receivedCount=d.packages.filter(pack=>pack.status==='대기').length;
   for(const pack of d.packages.filter(p=>p.status==='이동 중')){
    const worker=s.employees.find(e=>e.id===pack.worker),recipient=s.employees.find(e=>e.id===pack.recipient);
    if(worker&&recipient)route(worker,[recipient.home[0]+.6,recipient.home[1]],recipient.homeFloor);
   }
  }
  if(s.mode==='working')for(const d of s.deliveries.filter(d=>d.status==='물품 인수 중'))(d.members||[]).forEach((id,i)=>{
   const worker=s.employees.find(e=>e.id===id),target=LOBBY_DELIVERY.pickup[i];
   if(!worker||!target)return;
   const destination=worker.path.at(-1)??worker.pos;
   if(Math.hypot(destination[0]-target[0],destination[1]-target[1])>.1){
    worker.state='라운지에 놓인 배송 물품 인수하러 이동 중';route(worker,target,0);
   }
  });
  if(data.layoutVersion!==24){
   const oldLeadership=s.schedule.filter(meeting=>meeting.kind==='leadership');
   const pending=oldLeadership.filter(meeting=>!['done','cancelled'].includes(meeting.status));
   for(const e of s.employees)if(e.meetingKind==='leadership'){e.meetingSeat=null;e.meetingKind=null;work(s,e);route(e,e.home,e.homeFloor);}
   if(oldLeadership.length){
    const merged=leadershipRounds(s.random)[0];
    merged.at=Math.max(s.time+120,pending[0]?.at??oldLeadership[0].at);
    if(!pending.length){merged.status=oldLeadership.every(meeting=>meeting.status==='done')?'done':'cancelled';merged.ended=oldLeadership.at(-1).ended;}
    s.schedule=s.schedule.filter(meeting=>meeting.kind!=='leadership');s.schedule.push(merged);
   }
   for(const meeting of s.schedule)if(meeting.floor===2)meeting.room=0;
  }
  if(data.layoutVersion!==24){
   s.elevators=[newLift(),newLift()];s.elevator=s.elevators[0];s.transportStats=null;
   const previousLobbyPoints=[[[23,8.8],LOBBY.staff],[[23,11.6],LOBBY.waiting],[[26,11],LOBBY.delivery],[[24.8,4.6],LOBBY.loungeSpots[0]],[[26,4.6],LOBBY.loungeSpots[1]],[[27.2,4.6],LOBBY.loungeSpots[2]],[[25,3.4],LOBBY.welcome]];
   const oldLobbyPoints=data.layoutVersion>=14?[]:[...(data.layoutVersion===13?previousLobbyPoints:[]),[[26,3.4],LOBBY.staff],[[26,6.2],LOBBY.waiting],[[28,5.8],LOBBY.delivery],[[21.8,10],LOBBY.loungeSpots[0]],[[23,10],LOBBY.loungeSpots[1]],[[24.2,10],LOBBY.loungeSpots[2]],[[22,8.8],LOBBY.welcome],[[30,.2],ENTRY],[[13,-2.7],LOBBY.waiting],[[13,-1],LOBBY.delivery],[[13,-5.55],LOBBY.staff],[[12.1,9],LOBBY.loungeSpots[0]],[[13.2,9],LOBBY.loungeSpots[1]],[[14.3,9],LOBBY.loungeSpots[2]],[[11.8,7.8],LOBBY.welcome]];
   oldLobbyPoints.push([[11.3,-10.5],STOCKROOM.spots[0]],[[14,-10.5],STOCKROOM.spots[1]],[[16.8,-10.5],STOCKROOM.spots[2]],[[9.6,-9.45],STOCKROOM.door]);
   const relocate=point=>oldLobbyPoints.find(([old])=>Math.hypot(point[0]-old[0],point[1]-old[1])<.1)?.[1]??point;
   for(const e of [...s.employees,...s.visitors]){
    if(e.pos[0]>ENTRANCE_HALL.bounds.right)e.pos=[...ENTRY];
    if((data.layoutVersion??0)<16&&e.floor===3&&e.pos[0]>=5.8&&e.pos[0]<=17.8&&e.pos[1]>=5.4&&(e.cafe||e.coffeeVisit)){e.pos=[e.pos[0]+12.2,e.pos[1]];}
    if(data.layoutVersion===18||data.layoutVersion===19){
     const fromPreviousPantry=point=>{
      const previousScale=data.layoutVersion===18?.9:1,previousCenterZ=data.layoutVersion===18?7.5:5.85;
      const original=PANTRY_SPOTS.find(spot=>Math.hypot(23+(spot[0]-12)*previousScale-point[0],previousCenterZ+(spot[1]-7.4)*previousScale-point[1])<.15);
      return original?pantryPositionForFloor(original,1):point;
     };
     if(e.floor===1||e.floor===2)e.pos=[...fromPreviousPantry(e.pos)];
     const destinationFloor=e.liftRequest?.to??e.elevatorRide?.redirect?.floor??e.elevatorRide?.destination??e.path.findLast(point=>point.length===3)?.[2]??e.floor;
     if(destinationFloor===1||destinationFloor===2){
      const last=e.path.at(-1);if(last?.length===2)e.path[e.path.length-1]=[...fromPreviousPantry(last)];
      if(e.liftRequest)e.liftRequest.target=[...fromPreviousPantry(e.liftRequest.target)];
      if(e.elevatorRide?.redirect)e.elevatorRide.redirect.target=[...fromPreviousPantry(e.elevatorRide.redirect.target)];
     }
    }
    if((data.layoutVersion??0)<18){
     const oldPantry=point=>PANTRY_SPOTS.some(spot=>Math.hypot(spot[0]-point[0],spot[1]-point[1])<.15);
     if((e.floor===1||e.floor===2)&&oldPantry(e.pos))e.pos=pantryPositionForFloor(e.pos,e.floor);
     const destinationFloor=e.liftRequest?.to??e.elevatorRide?.redirect?.floor??e.elevatorRide?.destination??e.path.findLast(point=>point.length===3)?.[2]??e.floor;
     if(destinationFloor===1||destinationFloor===2){
      const last=e.path.at(-1);
      if(last?.length===2&&oldPantry(last))e.path[e.path.length-1]=pantryPositionForFloor(last,destinationFloor);
      if(e.liftRequest&&oldPantry(e.liftRequest.target))e.liftRequest.target=pantryPositionForFloor(e.liftRequest.target,destinationFloor);
      if(e.elevatorRide?.redirect&&oldPantry(e.elevatorRide.redirect.target))e.elevatorRide.redirect.target=pantryPositionForFloor(e.elevatorRide.redirect.target,destinationFloor);
     }
    }
    if(e.floor===0){
     e.pos=[...relocate(e.pos)];
     if(e.path.length){const target=e.path.at(-1);if(target.length===2)e.path[e.path.length-1]=[...relocate(target)];}
     if(e.liftRequest)e.liftRequest.target=[...relocate(e.liftRequest.target)];
    }
    if(e.elevatorRide){
     const ride=e.elevatorRide,target=ride.redirect?.target??e.path.at(-1)?.slice(0,2)??e.home;
     const destination=ride.redirect?.floor??ride.destination;e.elevatorRide=null;
     route(e,target,destination);
    }
   }
  }
  if(data.layoutVersion!==24)for(const e of [...s.employees,...s.visitors]){
   if(!e.path?.length)continue;
   const destination=e.liftRequest?.target??(e.path.at(-1)[0]>ENTRANCE_HALL.bounds.right?[...ENTRY]:e.path.at(-1).slice(0,2));
   const destinationFloor=e.liftRequest?.to??e.path.findLast(p=>p.length===3)?.[2]??e.floor;
   route(e,destination,destinationFloor);
  }
  if((data.layoutVersion!==24||data.cafeteriaLayoutVersion!==1)&&s.lunch&&s.lunch.status!=='done'){
   const seated=s.employees.filter(e=>!e.cafe&&!e.cafeteria&&['seat','seated'].includes(e.lunchStep));
   seated.forEach((e,i)=>{e.lunchSeat=i<CAFETERIA_SEATS.length?i:null;e.lunchStep=i<CAFETERIA_SEATS.length?'seat':CAFETERIA.serving.length;e.mealStartedAt=null;e.mealEndsAt=null;route(e,CAFETERIA_SEATS[i]??CAFETERIA.serving.at(-1),3);});
  }

  if(data.layoutVersion!==24||data.cafeLayoutVersion!==5){
   for(const e of s.employees){
    if(e.cafe&&e.visible&&!e.shiftEnded&&e.state!=='퇴근 중'&&!['cafe-freight','cardboard-recycling'].includes(e.assignment))route(e,e.home,3);
    const visit=e.coffeeVisit;if(!visit)continue;
    const entry=visit.useDiningDoor?CAFE_DINING_DOOR.entry:CAFE.entry;
    const target=visit.phase==='arriving'?entry:visit.phase==='queue'?[CAFE.queueStart[0]+Math.max(0,(s.cafe?.queue||[]).indexOf(e.id))*CAFE.queueSpacing,CAFE.queueStart[1]]:['order-walk','order'].includes(visit.phase)?CAFE.order:['pickup-walk','pickup'].includes(visit.phase)?CAFE.pickup:CAFE.seats[visit.seat??0];
    if(visit.phase==='chat')visit.phase='seat-walk';
    route(e,target,3,visit.useDiningDoor);
   }
  }
  if(data.layoutVersion!==24){
   for(const meeting of s.schedule.filter(meeting=>[1,2,4].includes(meeting.floor)&&['gathering','active'].includes(meeting.status))){
    if(meeting.kind==='team')meeting.floor=DEPT_FLOORS[meeting.dept];
    if(meeting.floor===2)meeting.room=0;
    meeting.status='gathering';meeting.started=null;
    getMeetingMembers(s,meeting).forEach((e,index)=>{e.meetingSeat=index;e.meetingKind=meeting.kind;e.state='회의실로 이동 중';route(e,meetingSeatsForFloor(meeting.floor,meeting.room)[index],meeting.floor);});
   }
   const ceo=s.employees.find(e=>e.role==='대표');
   if(ceo?.visible&&ceo.floor===2&&!ceo.assignment&&!ceo.meetingKind){ceo.state='회장실로 복귀 중';route(ceo,CEO_HOME,2);}
  }
  if(s.mode==='working'){
   for(const [dept,{floor}] of DEPARTMENT_LAYOUT.entries()){
    const existing=s.schedule.find(meeting=>meeting.kind==='team'&&meeting.dept===dept);
    if(existing){
     if(existing.floor!==floor){
      if(existing.status==='waiting'){existing.floor=floor;existing.room=floor===2?0:dept%2;}
     }
     continue;
    }
    const teamMeetings=s.schedule.filter(meeting=>meeting.kind==='team');
    s.schedule.push({id:`team-${dept}`,kind:'team',dept,room:floor===2?0:dept%2,floor,round:teamMeetings.length,at:Math.max(s.time+120,...teamMeetings.map(meeting=>meeting.at+120)),status:'waiting',started:null,ended:null});
   }
   s.schedule.filter(meeting=>meeting.kind==='leadership').forEach((meeting,index)=>{
    if(meeting.status==='waiting'){
     meeting.departments=leadershipRounds()[index]?.departments??meeting.departments;
     meeting.round=DEPTS.length+index;
     meeting.at=Math.max(meeting.at,...s.schedule.filter(other=>other.kind==='team').map(other=>other.at+120*(index+1)));
    }
   });
   for(const e of s.employees.filter(person=>person.dept>=0)){
    const previous=data.employees.find(person=>person.id===e.id);
    if(!previous){
     if(s.lunch&&s.lunch.status!=='done'){
      e.assignment='lunch';e.lunchStep='arriving';e.state='사내식당으로 이동 중';route(e,[15.5,-1],CAFETERIA.floor);
     }
     continue;
    }
    if(previous.homeFloor!==e.homeFloor&&e.visible&&!e.assignment&&!e.elevatorRide&&!e.meetingKind&&!e.restroom){
     e.state='자리로 이동 중';route(e,e.home,e.homeFloor);
    }
    if(!previous.home||previous.home[0]===e.home[0]&&previous.home[1]===e.home[1])continue;
    const wasHome=point=>point&&Math.hypot(point[0]-previous.home[0],point[1]-previous.home[1])<.05;
    const lunchResume=s.lunch?.saved?.find(person=>person.id===e.id);
    for(const resume of [lunchResume,e.coffeeVisit?.saved]){
     if(!resume)continue;
     if(resume.floor===e.homeFloor&&wasHome(resume.pos))resume.pos=[...e.home];
     const last=resume.path?.at(-1);
     if(wasHome(last))resume.path[resume.path.length-1]=[...e.home,...last.slice(2)];
    }
    const ride=e.elevatorRide?.redirect;
    if(wasHome(ride?.target??e.liftRequest?.target??e.path.at(-1)))route(e,e.home,e.homeFloor);
    else if(e.visible&&e.floor===e.homeFloor&&!e.path.length&&wasHome(e.pos))e.pos=[...e.home];
   }
  }
  for(const e of s.employees.filter(person=>person.lunchStep==='return-tray')){
   const target=TRAY_RETURN[e.trayReturnStep];
   const end=e.path.at(-1)??e.pos;
   if(target&&Math.hypot(end[0]-target[0],end[1]-target[1])>.05){
    e.lunchWaitUntil=null;
    route(e,target,CAFETERIA.floor);
   }
  }
  for(const delivery of s.basementDeliveries){
   const kitchen=delivery.id==='kitchen-freight';
   const groups=freightGroups(delivery);
   if(!kitchen&&!delivery.cardboard&&delivery.boxes.includes('stored')){
    const combined=s.cardboard;
    const combinedCollector=s.employees.find(e=>e.id===combined?.collector&&e.assignment==='cardboard-recycling');
    const kitchenCount=s.basementDeliveries.find(d=>d.id==='kitchen-freight')?.boxes.length??0;
    if(combined?.count>kitchenCount&&(combined.finished||combinedCollector)){
     delivery.cardboard={finished:true,count:0};
    }else{
     delivery.cardboard={};
     if(s.employees.some(e=>e.cafe&&e.id===combined?.lastBy)){
      delivery.cardboard.lastBy=combined.lastBy;
      delete combined.lastBy;
     }
    }
   }
   if(!kitchen&&s.mode==='working')for(const driver of s.visitors.filter(e=>delivery.drivers.includes(e.id)&&e.freight?.unpacking!=null)){
    const job=driver.freight;
    const slot=groups.findIndex(group=>group[0]===job.box);
    for(const i of groups[slot]??[])if(FREIGHT_UNPACKING[delivery.boxes[i]]||delivery.boxes[i]==='recycling')delivery.boxes[i]='staged';
    delete job.unpacking;
    delete driver.freightWorkUntil;
    driver.carrying=null;
    job.box=groups[slot+2]?.[0]??delivery.boxes.length;
    driver.state='트럭으로 돌아가는 중';
    routeFreightDriver(driver,driver.home,true);
   }
   const handlers=s.employees.filter(e=>e.assignment===delivery.id);
   for(const person of [...handlers,...s.visitors.filter(e=>e.visible&&delivery.drivers.includes(e.id))]){
    const index=person.freight?.unpacking??person.freight?.box??person.freightBox;
    const phase=delivery.boxes[index];
    const slot=groups.findIndex(group=>group.includes(index));
    const relocateUnpacking=!kitchen&&(data.cafeLayoutVersion??0)<2&&!!FREIGHT_UNPACKING[phase];
    const target=phase==='recycling'?(kitchen?LOADING_BAY.cardboard:LOADING_BAY.cafeCardboard):
     phase==='staged'||phase==='in-transit'?(kitchen?LOADING_BAY.kitchenDrop:LOADING_BAY.cafeStock)[slot]:
     (phase==='carried'&&!kitchen)||relocateUnpacking?LOADING_BAY.cafeStorage[slot]:null;
    const end=person.path.at(-1)??person.pos;
    if(!target||Math.hypot(end[0]-target[0],end[1]-target[1])<.05)continue;
    if(phase==='in-transit'&&person.pos[0]>LOADING_BAY.door[0])routeFreightDriver(person,target,false);
    else route(person,target,LOADING_BAY.floor);
   }
  }
  for(const delivery of s.basementDeliveries){
   const kitchen=delivery.id==='kitchen-freight';
   const job=kitchen?s.cardboard:delivery.cardboard;
   if(job?.collector==null||job.finished)continue;
   const collector=s.employees.find(e=>e.id===job.collector&&e.assignment==='cardboard-recycling');
   const pile=kitchen?LOADING_BAY.cardboard:LOADING_BAY.cafeCardboard;
   if(collector)route(collector,collector.carrying?LOADING_BAY.recycling:pile,LOADING_BAY.floor);
   else if(s.mode==='working'){
    const driver=s.visitors.find(e=>e.id===job.collector);
    if(driver){driver.assignment=null;driver.carrying=null;driver.visible=false;driver.path=[];}
    delete job.collector;
   }
  }
  for(const job of s.office?.jobs??[]){
   if(!job.report||job.report.version===2)continue;
   const minutes=s.office.minutes.find(m=>m.id===job.id);
   if(!minutes)continue;
   const profile=reviewFor(minutes);
   job.report.summary=profile[0]+' · '+profile[1];
   job.report.sections=job.report.sections.map(([name,rows])=>name==='보고 시점의 진행 상황'?['성과 및 진행 현황',[profile[1],profile[2]]]:[name,rows]);
   const message=s.office.mail.find(m=>m.reportId===job.id);
   if(message)message.body=job.report.summary;
   job.report.version=2;
  }
  s.layoutVersion=24;s.workflowVersion=8;return s;
 }catch{return null;}
}

function receiptDestination(s,d){
 const recipient=s.employees.find(e=>e.id===d.receiptRecipient&&e.dept===2)??s.employees.find(e=>e.dept===2);
 d.receiptRecipient=recipient.id;
 return [recipient.home[0]+.6,recipient.home[1]];
}
function makeDeliveries(s){return [{id:`parcel-${s.day}`,kind:'parcel',name:'CJ대한통운 택배 전달',at:160,count:4+Math.floor(s.random()*2),status:'예정'},{id:`supplies-${s.day}`,kind:'supplies',name:'식료품·비품 입고 및 탕비실 보충',at:600,count:3,status:'예정'}];}
function tickDeliveries(s,free){
 for(const d of s.deliveries||[]){
  const desk=s.employees.find(e=>e.stationary&&!e.cafeteria&&!e.cafe),workers=(d.members||[]).map(id=>s.employees.find(e=>e.id===id));
  let driver=s.visitors.find(v=>v.id===d.driver);
  if(driver&&['기사 도착 중','수령 확인 중','도장 확인 중'].includes(d.status)){
   const target=driver.path.at(-1)??driver.pos;
   if(Math.hypot(target[0]-LOBBY.delivery[0],target[1]-LOBBY.delivery[1])>.1){
    driver.state=`${d.count}개 배송 · 라운지로 이동 중`;route(driver,LOBBY.delivery,0);
   }
  }
  const release=e=>{e.assignment=null;e.carrying=null;e.state='자리로 이동 중';route(e,e.home);};
  if(d.status==='예정'&&s.time>=d.at){
   d.driver=d.id.startsWith('order-')?302:d.kind==='parcel'?300:301;driver={id:d.driver,name:d.kind==='parcel'?'CJ대한통운 기사':'식료품·비품 배송 기사',dept:-3,role:'배송 기사',floor:0,homeFloor:0,home:[...ENTRY],pos:[...ENTRY],path:[],visible:true,appearance:{...appearanceFor(d.driver),top:'#35699b'},state:`${d.count}개 배송 · 라운지로 이동 중`,carrying:d.count};s.visitors.push(driver);route(driver,LOBBY.delivery,0);d.status='기사 도착 중';log(s,`${d.name} · 배송 기사 방문`);
  }
  if(d.status==='기사 도착 중'&&!driver.path.length&&desk.visible&&!desk.assignment&&!desk.path.length&&Math.hypot(desk.pos[0]-LOBBY.staff[0],desk.pos[1]-LOBBY.staff[1])<.1&&s.time>=(desk.contactUntil||0)){desk.assignment=d.id;desk.state='데스크에서 배송 수량 확인 중';d.status='수령 확인 중';}
  if(d.status==='수령 확인 중'&&!desk.path.length){desk.state='배송 수량 확인 · 수령 도장 찍는 중';d.stampedAt=s.time;d.status='도장 확인 중';}
  if(d.status==='도장 확인 중'&&s.time-d.stampedAt>=4){
   driver.carrying=null;driver.state='퇴장 중';route(driver,ENTRY,0);
   d.receivedCount=d.count;desk.state='경영지원팀에 입고 연락 중';desk.contactUntil=s.time+4;
   d.status='경영지원팀 호출 중';d.notifiedAt=s.time;
   log(s,`서지은 · 라운지에 도착한 ${d.count}개 수령 확인 후 경영지원팀 연락`);
  }
  if(d.status==='경영지원팀 호출 중'&&s.time-d.notifiedAt>=4){
   if(desk.assignment===d.id){desk.assignment=null;desk.state='방문객 응대 대기';}
   const needed=d.kind==='parcel'?2:4;
   const atDesk=e=>e.visible&&!e.path.length&&!e.elevatorRide&&e.floor===e.homeFloor&&Math.hypot(e.pos[0]-e.home[0],e.pos[1]-e.home[1])<.15;
   const seated=s.employees.filter(e=>e.dept===7&&e.role==='팀원'&&atDesk(e)&&!e.pendingInterview&&!e.pendingClient&&!e.restroom&&(!e.assignment||(e.assignment==='stockroom'&&e.supplyTask?.kind==='personal')));
   if(seated.length>=needed)for(const e of seated){
    if(e.supplyTask?.kind==='personal'){e.supplyTask=null;e.assignment=null;e.carrying=null;}
    e.next=s.time;
   }
   const team=s.employees.filter(e=>e.dept===7&&e.role==='팀원'&&free(e)).sort((a,b)=>Number(atDesk(b))-Number(atDesk(a)));
   if(team.length<needed){d.waitReason=`경영지원팀 ${needed}명의 기존 일정 종료 대기`;continue;}
   d.members=team.slice(0,needed).map(e=>e.id);d.waitReason='';d.status='물품 인수 중';d.members.forEach((id,i)=>{const e=s.employees.find(e=>e.id===id);if(atDesk(e))log(s,`${e.name} · 자리 업무 마무리 후 배송 처리`);e.assignment=d.id;e.state='라운지에 놓인 배송 물품 인수하러 이동 중';route(e,LOBBY_DELIVERY.pickup[i],0);});
  }
  if(d.status==='물품 인수 중'&&workers.length&&workers.every(e=>!e.path.length)){
   d.status='배달 중';
   if(d.kind==='parcel'){
    if(!d.packages){
     const recipients=s.employees.filter(e=>!e.stationary&&e.dept!==7);
     for(let i=recipients.length-1;i>0;i--){const j=Math.floor(s.random()*(i+1));[recipients[i],recipients[j]]=[recipients[j],recipients[i]];}
     d.packages=recipients.slice(0,d.count).map(e=>({recipient:e.id,status:'대기'}));
    }
    d.packages.forEach((pack,i)=>{pack.worker=workers[i%workers.length].id;});
    d.receivedCount=d.packages.filter(pack=>pack.status==='대기').length;
   }else{
    d.receivedCount=0;
    workers.forEach((e,i)=>{e.carrying=i===3?'\uC601\uC218\uC99D':'\uC2DD\uB8CC\uD488\u00B7\uBE44\uD488';e.state=i===3?'\uD68C\uACC4\uD300\uC5D0 \uC601\uC218\uC99D \uC804\uB2EC\uD558\uB7EC \uC774\uB3D9 \uC911':`${floorLevel(i)+1}\uCE35 \uD0D5\uBE44\uC2E4 \uBCF4\uCDA9\uD558\uB7EC \uC774\uB3D9 \uC911`;route(e,i===3?receiptDestination(s,d):pantrySpotsForFloor(i)[0],i===3?2:i);});
   }
  }
  if(d.status!=='배달 중')continue;
  if(d.kind==='parcel'){
   workers.forEach((e,i)=>{
    if(e.assignment!==d.id||e.path.length||e.elevatorRide)return;
    const pack=d.packages.find(p=>p.worker===e.id&&p.status!=='완료');
    if(!pack){release(e);return;}
    const recipient=s.employees.find(p=>p.id===pack.recipient);
    if(pack.status==='이동 중'){
     pack.status='완료';pack.deliveredAt=s.time;e.carrying=null;
     log(s,`${e.name} · ${recipient.name} 자리에 택배 전달 완료`);
     return;
    }
    const pickup=LOBBY_DELIVERY.pickup[i];
    if(e.floor!==0||Math.hypot(e.pos[0]-pickup[0],e.pos[1]-pickup[1])>.1){
     e.state='다음 택배를 받으러 라운지로 이동 중';route(e,pickup,0);return;
    }
    pack.status='이동 중';d.receivedCount--;e.carrying='택배';
    e.state=`${recipient.name} 자리에 택배 전달하러 이동 중`;
    route(e,[recipient.home[0]+.6,recipient.home[1]],recipient.homeFloor);
   });
   if(d.packages.every(pack=>pack.status==='완료')){
    workers.filter(e=>e.assignment===d.id).forEach(release);d.status='완료';
   }
  }else{
   workers.forEach((e,i)=>{
    if(e.assignment!==d.id||e.path.length)return;
    if(i<3&&d.stockStages?.[e.id]){
      if(d.stockStages[e.id]==='walking'){d.stockStages[e.id]='storing';d.arrivals[e.id]=s.time;e.state='\uB0A8\uC740 \uBE44\uD488 \uCC3D\uACE0\uC5D0 \uBCF4\uAD00 \uC911';}
      else if(s.time-d.arrivals[e.id]>=5){s.stockroom.supplies+=4;d.stockStages[e.id]='done';log(s,`${e.name} ? \uB0A8\uC740 \uBE44\uD488 \uCC3D\uACE0 \uBCF4\uAD00 \uC644\uB8CC`);release(e);}
      return;
    }
    if(i===3){
      const accountant=s.employees.find(p=>p.id===d.receiptRecipient);
      const stocked=workers.slice(0,3).every(worker=>d.stockStages?.[worker.id]==='done');
      if(!stocked||(!d.receiptStarted&&(!free(accountant)||accountant.floor!==accountant.homeFloor||Math.hypot(accountant.pos[0]-accountant.home[0],accountant.pos[1]-accountant.home[1])>.15))){e.state='\uD0D5\uBE44\uC2E4 \uC815\uB9AC \uBC0F \uD68C\uACC4\uD300 \uC778\uACC4 \uB300\uAE30';return;}
      if(!d.receiptStarted){d.receiptStarted=true;accountant.assignment=d.id;accountant.state='\uBE44\uD488 \uC601\uC218\uC99D \uC778\uC218 \uD655\uC778 \uC911';delete d.arrivals?.[e.id];}
    }
    d.arrivals??={};
    if(d.arrivals[e.id]==null){d.arrivals[e.id]=s.time;e.state=i===3?'\uD68C\uACC4\uD300\uC5D0 \uC601\uC218\uC99D \uC778\uACC4 \uC911':`${i+1}\uCE35 \uD0D5\uBE44\uC2E4 \uBE44\uD488 \uCC44\uC6B0\uB294 \uC911`;}
    if(s.time-d.arrivals[e.id]<6)return;
    if(i===3){const accountant=s.employees.find(p=>p.id===d.receiptRecipient);if(accountant?.assignment===d.id)release(accountant);d.receiptHandedAt=s.time;log(s,'\uD68C\uACC4\uD300 \uBE44\uD488 \uC601\uC218\uC99D \uC778\uACC4 \uC644\uB8CC');release(e);return;}
    s.pantryStock[i]+=2;
    d.stockStages??={};d.stockStages[e.id]='walking';
    e.carrying='\uB0A8\uC740 \uBE44\uD488';e.state='\uB0A8\uC740 \uBE44\uD488 \uCC3D\uACE0\uB85C \uC6B4\uBC18 \uC911';
    route(e,STOCKROOM.spots[i],0);
   });
   if(workers.every(e=>e.assignment!==d.id))d.status='완료';
  }
  if(d.status==='완료'){d.ended=s.time;log(s,`${d.name} 완료`);}
 }
}

function makeSupplyJobs(){
 return [0,1,4,2].flatMap(floor=>['pantry','paper'].map(kind=>({id:`morning-${floor}-${kind}`,floor,kind,at:40+floor*6,status:'waiting'})));
}
function startSupplyPickup(s,e,job=null){
 if(e.stationary||e.assignment||e.pendingInterview||e.pendingClient||e.restroom||e.role==='대표')return false;
 s.stockroom??={supplies:120,paper:60};
 const kind=job?.kind??'personal',resource=kind==='paper'?'paper':'supplies';
 if(s.stockroom[resource]<=0)return false;
 const slot=STOCKROOM.spots.findIndex((_,i)=>!s.employees.some(other=>other.supplyTask?.slot===i&&['fetching','picking'].includes(other.supplyTask.phase)));
 if(slot<0)return false;
 e.supplyTask={kind,slot,phase:'fetching',floor:job?.floor??e.homeFloor,jobId:job?.id};
 e.assignment='stockroom';e.state=kind==='personal'?'필요한 물품 가지러 창고로 이동 중':'오전 보충 물품 가지러 창고로 이동 중';
 route(e,STOCKROOM.spots[slot],0);
 if(job){job.status='active';job.worker=e.id;}
 return true;
}
function tickStockroom(s,free){
 s.stockroom??={supplies:120,paper:60};s.copierPaper??=[20,20,20];s.pantryStock??=[10,10,10];s.copierPaper[4]??=20;s.pantryStock[4]??=10;
 s.supplyJobs??=makeSupplyJobs();
 for(const e of s.employees){
  const task=e.supplyTask;
  if(!task)continue;
  if(e.assignment!=='stockroom'){e.supplyTask=null;continue;}
  if(e.path.length)continue;
  const job=s.supplyJobs.find(j=>j.id===task.jobId);
  const finish=()=>{if(job){job.status='done';job.ended=s.time;}e.supplyTask=null;e.assignment=null;e.carrying=null;e.state='자리로 이동 중';route(e,e.home);};
  if(task.phase==='fetching'){task.phase='picking';task.until=s.time+4;e.state='창고에서 필요한 물품 꺼내는 중';}
  else if(task.phase==='picking'&&s.time>=task.until){
   const resource=task.kind==='paper'?'paper':'supplies';
   if(s.stockroom[resource]<=0){finish();continue;}
   s.stockroom[resource]--;e.carrying=task.kind==='paper'?'복사용지':'공용 비품';task.phase='carrying';
   if(task.kind==='personal'){e.state='창고 물품을 자기 자리로 가져가는 중';route(e,e.home);}
   else {e.state=task.kind==='paper'?`${floorLevel(task.floor)+1}층 복사용지 보충하러 이동 중`:`${floorLevel(task.floor)+1}층 탕비실 비품 보충하러 이동 중`;route(e,task.kind==='paper'?DOCUMENT_STATION.copier.spot:pantrySpotsForFloor(task.floor)[0],task.floor);}
  }else if(task.phase==='carrying'){
   task.phase='stocking';task.until=s.time+5;
   e.state=task.kind==='paper'?'복사기에 종이 채우는 중':task.kind==='pantry'?'탕비실 비품 채우는 중':'가져온 물품 정리 중';
  }else if(task.phase==='stocking'&&s.time>=task.until){
   if(task.kind==='paper')s.copierPaper[task.floor]+=100;
   if(task.kind==='pantry')s.pantryStock[task.floor]+=5;
   log(s,`${e.name} · ${task.kind==='paper'?`${floorLevel(task.floor)+1}층 복사용지 보충`:task.kind==='pantry'?`${floorLevel(task.floor)+1}층 탕비실 보충`:'창고 물품 수령'} 완료`);
   finish();
  }
 }
 for(const job of s.supplyJobs){
  if(job.status!=='waiting'||s.time<job.at)continue;
  const worker=s.employees.find(e=>e.dept===7&&e.role==='팀원'&&free(e));
  if(worker)startSupplyPickup(s,worker,job);
 }
}

function startDocumentTask(s,e){
 const kind=s.random()<.5?'copy':'filing';
 const spots=kind==='copy'?[DOCUMENT_STATION.copier.spot]:DOCUMENT_STATION.cabinets.map(c=>c.spot);
 const slot=spots.findIndex((_,i)=>!s.employees.some(other=>other.documentTask?.kind===kind&&other.documentTask.slot===i&&other.documentTask.floor===e.floor));
 if(slot<0)return false;
 e.documentTask={kind,slot,floor:e.floor,phase:'walking'};
 e.assignment='documents';
 e.state=kind==='copy'?'\uBCF5\uC0AC\uAE30\uB85C \uC774\uB3D9 \uC911':'\uC11C\uB958 \uCE90\uBE44\uB2DB\uC73C\uB85C \uC774\uB3D9 \uC911';
 route(e,spots[slot],e.floor);
 return true;
}
function tickDocumentTasks(s){
 for(const e of s.employees){
  const task=e.documentTask;
  if(!task)continue;
  if(e.assignment!=='documents'){e.documentTask=null;continue;}
  if(e.path.length)continue;
  if(task.phase==='walking'){
   task.phase='working';task.until=s.time+(task.kind==='copy'?7:10);
   e.state=task.kind==='copy'?'\uC11C\uB958 \uBCF5\uC0AC \uC911':'\uCE90\uBE44\uB2DB\uC5D0 \uC11C\uB958 \uC815\uB9AC \uC911';
  }else if(s.time>=task.until){
   log(s,`${e.name} ? ${e.state} \uC644\uB8CC`);
   e.documentTask=null;e.assignment=null;e.state='\uC790\uB9AC\uB85C \uC774\uB3D9 \uC911';route(e,e.home);
  }
 }
}

// 12:25 departure; admit diners in their actual cafeteria arrival order.
function tickLunch(s){
 if(s.time<410||s.lunch?.status==='done')return false;
 if(s.lunch&&s.lunch.version!==2){s.lunch=null;for(const e of s.employees){if(e.assignment==='lunch')e.assignment=null;e.lunchStep=null;e.meal=null;}}
 if(!s.lunch){
  for(const e of s.employees)if(e.coffeeVisit&&!e.coffeeVisit.staffMealBreak)finishCoffeeVisit(s,e);
  s.lunch={status:'gathering',version:2,queue:[],arrivalCounter:0,saved:s.employees.map(e=>({id:e.id,state:e.state,assignment:e.assignment,path:e.path.map(p=>[...p]),pos:[...e.pos],floor:e.floor}))};
  s.employees.filter(e=>!e.cafe&&!e.coffeeVisit?.staffMealBreak).forEach(e=>{e.assignment='lunch';e.lunchStep=e.cafeteria?null:'arriving';e.state=e.cafeteria?e.state:'사내식당으로 이동 중';if(!e.cafeteria)route(e,[15.5,-1],3);});
  const event=s.events.find(e=>e.kind==='lunch');if(event){event.status='이동 중';event.location='지하 1층 사내식당';event.members=s.employees.map(e=>e.id);}
  log(s,'12시 25분 · 직원들이 사내식당으로 이동합니다. 도착 순서대로 배식합니다.');
 }
 const diners=s.employees.filter(e=>!e.cafeteria&&!e.cafe);
 if(!Array.isArray(s.lunch.queue)){
  s.lunch.queue=diners.filter(e=>e.lunchStep==='queue').map(e=>e.id);
  s.lunch.arrivalCounter=s.lunch.queue.length;
 }
 for(const e of diners){
  if(e.lunchStep!=='arriving'||e.floor!==3||e.elevatorRide||e.path.length)continue;
  e.lunchArrivedAt=s.time;e.lunchArrivalOrder=s.lunch.arrivalCounter++;
  e.lunchStep='queue';e.state='도착 순서대로 배식 대기 중';s.lunch.queue.push(e.id);
  const slot=s.lunch.queue.length-1;
  route(e,[-14.8+slot*.65,-1.1],3);
 }
 if(s.time>=400&&!s.lunch.foodReady){s.lunch.foodReady=true;log(s,'12시 20분 · 음식 준비 완료, 식판과 수저를 챙겨 배식합니다.');}
 const stages=[CAFETERIA.pickup,...CAFETERIA.serving];
 for(const e of diners){
  if(!s.lunch.foodReady||e.floor!==3||e.path.length||e.elevatorRide)continue;
  if(e.lunchStep==='queue'){
   if(s.lunch.queue[0]!==e.id)continue;
   if(diners.some(other=>other!==e&&other.lunchStep===0))continue;
   s.lunch.queue.shift();
   s.lunch.queue.forEach((id,i)=>{const person=diners.find(p=>p.id===id);if(person)route(person,[-14.8+i*.65,-1.1],3);});
   e.lunchStep=0;e.state='식판과 수저 받으러 이동 중';route(e,stages[0],3);
  }else if(typeof e.lunchStep==='number'){
   if(s.time<(e.lunchWaitUntil??0))continue;
   if(!e.lunchWaitUntil){e.lunchWaitUntil=s.time+.1;continue;}
   const step=e.lunchStep;
   if(step===0)e.meal={tray:true,utensils:true,foods:0};else e.meal.foods=step;
   const next=step+1;
   if(next<stages.length){
    if(diners.some(other=>other!==e&&other.lunchStep===next))continue;
    e.lunchStep=next;e.lunchWaitUntil=null;e.state=['밥 배식받는 중','국 배식받는 중','반찬 배식받는 중','추가 반찬 배식받는 중'][next-1];
    e.path=[[...stages[next]]];
   }else{
    const occupied=new Set(diners.filter(other=>other!==e&&other.lunchSeat!=null).map(other=>other.lunchSeat));
    const seat=CAFETERIA_SEATS.findIndex((_,i)=>!occupied.has(i));
    if(seat<0){e.lunchSeat=null;e.state='빈 식사 좌석 대기 중';continue;}
    e.lunchSeat=seat;
    e.lunchStep='seat';e.state='음식을 받아 빈자리로 이동 중';route(e,CAFETERIA_SEATS[e.lunchSeat],3);
   }
  }else if(e.lunchStep==='seat'){
   e.lunchStep='seated';e.mealStartedAt=Math.max(420,s.time);e.mealEndsAt=e.mealStartedAt+10;e.state=s.time>=420?'점심 식사 중':'식사 시작 대기';
  }else if(e.lunchStep==='seated'&&s.time>=420){
   e.mealStartedAt??=Math.max(420,s.time);e.mealEndsAt??=e.mealStartedAt+10;e.state='점심 식사 중';
   if(s.time>=e.mealEndsAt){
    e.mealFinishedAt=s.time;e.lunchStep='return-tray';e.trayReturnStep=0;e.lunchSeat=null;e.energy=Math.min(100,e.energy+15);
    e.state='퇴식구로 이동 중';route(e,TRAY_RETURN[0],3);
   }
  }else if(e.lunchStep==='return-tray'){
   const step=e.trayReturnStep;
   if(e.lunchWaitUntil==null){
    e.state=['잔반 비우는 중','수저 분리하는 중','식판 반납 중'][step];
    if(step===0&&e.meal)e.meal.foods=0;
    e.lunchWaitUntil=s.time+.6;
   }else if(s.time>=e.lunchWaitUntil){
    e.lunchWaitUntil=null;
    if(step+1<TRAY_RETURN.length){
     e.trayReturnStep++;
     route(e,TRAY_RETURN[step+1],3);
    }else{
     e.lunchStep='finished';e.meal=null;delete e.trayReturnStep;
     restoreLunchWork(s,e,e.id%5===0);
    }
   }
  }
 }
 if(s.time>=420&&diners.some(e=>e.lunchStep==='seated'||e.lunchStep==='finished')){
  if(s.lunch.status==='gathering'){s.lunch.status='eating';s.lunch.started=s.time;log(s,'전 직원이 사내식당에서 점심을 먹습니다.');}
  const event=s.events.find(e=>e.kind==='lunch');if(event){event.status='진행 중';event.started=s.lunch.started;}
 }
 if(diners.every(e=>e.lunchStep==='finished')){
  s.lunch.status='done';s.lunch.ended=s.time;
  for(const e of s.employees.filter(p=>p.cafeteria&&!p.coffeeVisit?.staffMealBreak&&!s.lunch.saved.find(saved=>saved.id===p.id&&saved.assignment==='coffee-visit')))restoreLunchWork(s,e);
  const event=s.events.find(e=>e.kind==='lunch');if(event)event.status='완료';
  log(s,'점심 식사를 마치고 업무에 복귀합니다.');return false;
 }
 return true;
}

function restoreLunchWork(s,e,visitCafe=false){
 e.lunchWaitUntil=null;
 const saved=s.lunch.saved.find(p=>p.id===e.id);
 e.assignment=saved?.assignment??null;e.state=saved?.state??'자리로 이동 중';
 const target=saved?.path.at(-1);
 const pos=target?.slice(0,2)??saved?.pos??e.home;
 const floor=saved?.path.findLast(p=>p.length===3)?.[2]??saved?.floor??e.homeFloor;
 if(visitCafe&&!e.assignment&&!e.pendingInterview&&!e.pendingClient&&startCoffeeVisit(s,e,{pos,floor}))return;
 route(e,pos,floor);
}

function tickCafeteriaAfternoon(s,e){
 const dietitian=e.role==='영양사';
 if(!dietitian&&s.time>=COOK_SHIFT_END){
  if(!e.earlyDeparture){
   e.earlyDeparture=true;e.assignment=null;e.kitchenTool=null;e.kitchenAction=null;e.carrying=null;
   if(e.visible){
    if(e.casualClothes){e.state='퇴근 중';route(e,ENTRY,0);}
    else beginStaffChanging(s,e,true);
    log(s,`${e.name} · 오후 3시 조리 업무 종료, 퇴근합니다.`);
   }
  }
  return true;
 }
 if(!dietitian&&e.visible&&s.time>=COOK_WRAP_UP_AT){
  if(e.coffeeVisit)finishCoffeeVisit(s,e);
  if(!e.casualClothes)beginStaffChanging(s,e,true,true);
  else if(e.assignment!=='staff-rest')sendCookToRest(e);
  else if(!e.path.length&&!e.elevatorRide){
   const [x,z]=STAFF_ROOM.rest[(e.id-42)%4];
   if(e.floor!==STAFF_ROOM.floor||Math.hypot(e.pos[0]-x,e.pos[1]-z)>.05)sendCookToRest(e);
   else e.state='조리사 휴게실에서 쉬는 중';
  }
  return true;
 }
 if(e.coffeeVisit)return true;
 if(s.lunch?.status!=='done')return false;
 const record=s.cafeteriaRecord??={day:s.day,cleaningStarted:s.time,receiptStatus:'전달 예정',menuStatus:'작성 예정'};
 record.cleaningStaff=s.employees.filter(p=>p.cafeteria&&p.role!=='영양사').map(p=>p.id);
 if(!dietitian)return false;
 if(!e.visible)return true;
 const job=e.afternoonJob??={phase:'ready'};
 e.assignment='dietitian-afternoon';
 if(job.phase==='ready'||job.phase==='cleanup'){
  job.phase='changing-walk';e.kitchenTool=null;e.kitchenAction=null;e.state='영양사 사무실로 이동 · 환복 준비';route(e,DIETITIAN_OFFICE.changing,3);return true;
 }
 if(e.path.length||e.elevatorRide)return true;
 if(job.phase==='changing-walk'){job.phase='changing';job.until=s.time+6;e.state='가운 벗고 평상복으로 갈아입는 중';return true;}
 if(job.phase==='changing'){
  if(s.time<job.until)return true;
  e.casualClothes=true;job.phase='office';e.state='식비 정산·영수증 정리 중';route(e,DIETITIAN_OFFICE.seat,3);return true;
 }
 if(job.phase==='office'){
  e.state='식비 정산·음식 예산 영수증 정리 중';
  if(s.time<780)return true;
  const accountant=s.employees.find(p=>p.dept===2);
  if(!accountant)return true;
  job.recipient=accountant.id;job.phase='receipt-walk';e.carrying='영수증';e.state='회계팀에 음식 예산 영수증 전달하러 이동 중';
  record.receiptStatus='회계팀으로 이동 중';record.receiptDepartedAt=s.time;
  route(e,[accountant.home[0]+.65,accountant.home[1]],accountant.homeFloor);return true;
 }
 if(job.phase==='receipt-walk'){
  const accountant=s.employees.find(p=>p.id===job.recipient);
  const ready=accountant?.visible&&!accountant.path.length&&!accountant.elevatorRide&&!accountant.assignment&&!accountant.restroom&&!accountant.pendingInterview&&!accountant.pendingClient&&!['회의 중','회의 대기','회의실로 이동 중'].includes(accountant.state)&&accountant.floor===accountant.homeFloor&&Math.hypot(accountant.pos[0]-accountant.home[0],accountant.pos[1]-accountant.home[1])<.2;
  if(!ready){e.state='회계팀 담당자 영수증 인수 대기';return true;}
  accountant.assignment='meal-budget-receipt';accountant.state='음식 예산 영수증 인수·확인 중';
  job.phase='receipt-handoff';job.until=s.time+5;e.state='음식 예산 영수증 전달 중';return true;
 }
 if(job.phase==='receipt-handoff'){
  if(s.time<job.until)return true;
  const accountant=s.employees.find(p=>p.id===job.recipient);
  if(accountant?.assignment==='meal-budget-receipt'){accountant.assignment=null;work(s,accountant);}
  record.receiptStatus='전달 완료';record.receiptHandedAt=s.time;record.receiptRecipient=job.recipient;
  log(s,'영양사 · 회계팀에 음식 예산 영수증 전달 완료');e.carrying=null;
  job.phase='return-office';e.state='영양사 사무실로 복귀 중';route(e,DIETITIAN_OFFICE.seat,3);return true;
 }
 if(job.phase==='return-office'){
  job.phase='menu-mail';job.until=s.time+10;e.state='다음 날 배식표 작성·경영지원팀 메일 준비 중';record.menuStatus='메일 작성 중';return true;
 }
 if(job.phase==='menu-mail'){
  if(s.time<job.until)return true;
  const menus=[['잡곡밥','미역국','닭갈비','시금치무침','배추김치'],['현미밥','된장국','돼지불고기','콩나물무침','깍두기'],['쌀밥','계란국','두부조림','야채볶음','배추김치']];
  const menu=menus[s.day%menus.length];
  const message={id:`meal-menu-${s.day}`,day:s.day,time:s.time,from:e.id,toDept:7,recipients:s.employees.filter(p=>p.dept===7).map(p=>p.id),subject:`DAY ${s.day+1} 배식표 공유`,menu,body:`다음 날 점심: ${menu.join(' · ')}. 배식 시각 12:30. 인원·식재료 예산 및 알레르기 확인 요청.`};
  s.internalMail??=[];
  if(!s.internalMail.some(m=>m.id===message.id))s.internalMail.unshift(message);
  record.menuStatus='경영지원팀 메일 공유 완료';record.menuSharedAt=s.time;record.nextDayMenu=menu;
  log(s,'영양사 → 경영지원팀 · 다음 날 배식표 메일 공유 완료');job.phase='office-work';job.until=s.time+16;job.task=0;
 }
 if(job.phase==='office-work'){
  const tasks=['다음 날 배식표·영양 균형 조정 중','식재료 발주량·재고 확인 중','알레르기·특별식 대상 확인 중','급식 예산·식수 인원 검토 중','조리·위생 점검 기록 작성 중'];
  if(s.time>=job.until){job.task=(job.task+1)%tasks.length;job.until=s.time+16;}
  e.state=tasks[job.task];e.kitchenAction=null;e.kitchenTool=null;
 }
 return true;
}

function startCoffeeVisit(s,e,resume={pos:[...e.pos],floor:e.floor},staffMealBreak=false){
 if(e.changingJob||e.assignment==='staff-rest')return false;
 if(e.cafe||e.coffeeVisit||s.cafe?.closed||!s.cafe?.open||s.employees.filter(p=>p.coffeeVisit).length>=6)return false;
 const snapshot={state:e.state,assignment:e.assignment??null,...resume};
 const useDiningDoor=e.floor===CAFE.floor&&e.pos[0]<CAFE.bounds.left&&(e.cafeteria||e.lunchStep==='finished');
 e.coffeeVisit={phase:'arriving',saved:snapshot,useDiningDoor,staffMealBreak};e.assignment='coffee-visit';e.kitchenAction=null;e.kitchenTool=null;
 e.state='지하 커피숍으로 커피 사러 이동 중';
 route(e,useDiningDoor?CAFE_DINING_DOOR.entry:CAFE.entry,CAFE.floor,useDiningDoor);return true;
}

function tickCafe(s){
 const cafe=s.cafe??={queue:[],sales:[],open:false};
 const staff=s.employees.filter(e=>e.cafe);
 for(const e of staff){
  if(['cafe-freight','cardboard-recycling','cafe-maintenance'].includes(e.assignment))continue;
  if(e.shiftEnd!=null&&s.time>=e.shiftEnd){
   if(!e.shiftEnded){e.shiftEnded=true;e.assignment=null;e.baristaAction=null;e.state=e.visible?'퇴근 중':'퇴근';if(e.visible)route(e,ENTRY,0);log(s,`${e.name} · ${businessTime(e.shiftEnd)} 커피숍 교대 퇴근`);}
   continue;
  }
  if(!e.shiftStarted&&s.time>=e.shiftStart){
   e.shiftStarted=true;e.visible=true;e.floor=0;e.pos=[...ENTRY];e.assignment='cafe-shift';e.state='커피숍 출근 중';route(e,e.home,3);
   log(s,`${e.name} · ${businessTime(e.shiftStart)} ${e.role} 출근`);
  }
  if(e.shiftStarted&&e.floor===3&&!e.path.length&&!e.elevatorRide){e.state=s.time<CAFE_OPEN_AT?'카페 오픈 준비 중':e.role==='커피숍 점장'?'매장 운영·원두 재고 확인 중':'주문 접수·커피 제조 대기';e.baristaAction=null;}
 }
 const ready=staff.filter(e=>e.visible&&!e.shiftEnded&&e.assignment==='cafe-shift'&&e.floor===3&&!e.path.length&&!e.elevatorRide);
 cafe.open=s.time>=CAFE_OPEN_AT&&ready.length>0;
 if(!cafe.open){tickCafeMaintenance(s,ready);return;}
 for(const e of s.employees){
  if(e.coffeeVisit&&e.assignment!=='coffee-visit')e.coffeeVisit=null;
 }
 cafe.queue=cafe.queue.filter(id=>s.employees.find(e=>e.id===id)?.coffeeVisit?.phase==='queue');
 const customers=s.employees.filter(e=>e.coffeeVisit);
 for(const e of customers){
  const visit=e.coffeeVisit;
  if(e.cafeteria&&e.role!=='영양사'&&s.time>=COOK_WRAP_UP_AT){finishCoffeeVisit(s,e);continue;}
  if(e.path.length||e.elevatorRide)continue;
  if(visit.phase==='arriving'){
   visit.phase='queue';visit.arrivedAt=s.time;cafe.queue.push(e.id);e.state='커피 주문 순서 대기';route(e,[CAFE.queueStart[0]+cafe.queue.indexOf(e.id)*CAFE.queueSpacing,CAFE.queueStart[1]],3);
  }else if(visit.phase==='queue'){
   if(cafe.queue[0]!==e.id||!ready.length||customers.some(p=>p!==e&&['order-walk','order'].includes(p.coffeeVisit?.phase)))continue;
   cafe.queue.shift();cafe.queue.forEach((id,i)=>{const waiting=s.employees.find(p=>p.id===id);if(waiting?.coffeeVisit?.phase==='queue')route(waiting,[CAFE.queueStart[0]+i*CAFE.queueSpacing,CAFE.queueStart[1]],3);});visit.phase='order-walk';e.state='커피 주문·결제하러 이동 중';route(e,CAFE.order,3);
  }else if(visit.phase==='order-walk'){
   visit.phase='order';visit.until=s.time+2;e.state='커피 주문·결제 중';
  }else if(visit.phase==='order'){
   if(!ready.length)continue;
   const barista=ready.find(p=>p.barSlot===0)??ready[0];barista.state='커피 주문·결제 응대 중';barista.baristaAction='order';
   if(s.time<visit.until||customers.some(p=>p!==e&&['pickup-walk','pickup'].includes(p.coffeeVisit?.phase)))continue;
   visit.phase='pickup-walk';e.state='제조한 커피 받으러 이동 중';e.path=[[...CAFE.pickup]];
  }else if(visit.phase==='pickup-walk'){
   visit.phase='pickup';visit.until=s.time+3;e.state='커피 제조·픽업 대기';
  }else if(visit.phase==='pickup'){
   if(!ready.length)continue;
   const barista=ready.find(p=>p.barSlot===1)??ready[0];barista.state='에스프레소 추출·커피 제조 중';barista.baristaAction='brew';
   if(s.time<visit.until)continue;
   e.coffeeCup=true;e.coffeeCupUntil=s.time+90;e.energy=Math.min(100,e.energy+12);
   cafe.sales.unshift({time:s.time,customer:e.id,drink:e.id%2?'카페라테':'아메리카노'});cafe.sales=cafe.sales.slice(0,40);
   cafe.displayRefills=Math.max(0,(cafe.displayRefills??0)-1);
   const occupied=new Set(customers.map(p=>p.coffeeVisit?.seat).filter(i=>i!=null));
   const seat=CAFE.seats.findIndex((_,i)=>!occupied.has(i));
   if(seat>=0&&!e.cafeteria&&s.random()<.5){visit.phase='seat-walk';visit.seat=seat;e.state='커피 들고 카페 자리로 이동 중';route(e,CAFE.seats[seat],3);}
   else finishCoffeeVisit(s,e);
  }else if(visit.phase==='seat-walk'){visit.phase='chat';visit.until=s.time+12;e.state='커피 마시며 쉬는 중';}
  else if(visit.phase==='chat'){e.state=customers.some(p=>p!==e&&p.coffeeVisit?.phase==='chat')?'커피 마시며 동료와 수다 중':'커피 마시며 쉬는 중';if(s.time>=visit.until)finishCoffeeVisit(s,e);}
 }
 tickCafeMaintenance(s,ready);
 for(const e of s.employees){
  if(e.coffeeCupUntil!=null&&s.time>=e.coffeeCupUntil)e.coffeeCup=false;
  if(!e.visible||e.cafe||e.coffeeVisit||e.path.length||e.elevatorRide||e.pendingInterview||e.pendingClient||e.restroom||e.documentTask||e.supplyTask||e.carrying||['출근 중','퇴근 중','회의 중','회의 대기','회의실로 이동 중'].includes(e.state))continue;
  const period=s.time>=60&&s.time<300?'morning':s.time>=600&&s.time<840?'afternoon':null;
  if(!period||e.coffeePeriods?.[period]||s.time<(e.nextCoffeeAt??0))continue;
  if(e.cafeteria){
   if(e.earlyDeparture||e.role!=='영양사'&&s.time>=COOK_WRAP_UP_AT||e.assignment&&e.assignment!=='dietitian-afternoon')continue;
   if(e.role==='영양사'&&e.afternoonJob&&(!['office','office-work'].includes(e.afternoonJob.phase)||(e.afternoonJob.phase==='office'&&s.time>=700)))continue;
   if(s.employees.some(p=>p.cafeteria&&p.coffeeVisit))continue;
  }else if(e.stationary||e.assignment)continue;
  e.nextCoffeeAt=s.time+24+(e.id%7)*6;
  if(e.id%5!==0&&!e.cafeteria&&s.random()>.28)continue;
  if(startCoffeeVisit(s,e)){e.coffeePeriods??={};e.coffeePeriods[period]=true;}
 }
}

function tickCafeMaintenance(s,ready){
 const cafe=s.cafe;
 const tasks=[
  {spot:[21.4,9.1],label:'카페 바닥 청소',tool:'mop'},
  {spot:LOADING_BAY.cafeStorage[0],label:'매대 재고 보충',refill:true},
  {spot:LOADING_BAY.cafeStorage[1],label:'카페 창고 정리'},
 ];
 const job=cafe.maintenance;
 if(job){
  const worker=s.employees.find(e=>e.id===job.worker&&e.visible&&e.assignment==='cafe-maintenance');
  if(!worker){cafe.maintenance=null;return;}
  if(worker.path.length||worker.elevatorRide)return;
  const task=tasks[job.step];
  if(job.phase==='walking'&&task.refill){
   job.phase='delivering';worker.carrying='매대 보충용 재고';worker.state='창고 재고를 상품 매대로 옮기는 중';
   route(worker,LOADING_BAY.cafeStorage.at(-1),CAFE.floor);return;
  }
  if(job.phase!=='working'){
   job.phase='working';job.until=s.time+7;
   worker.carrying=null;worker.kitchenTool=task.tool??null;worker.baristaAction='maintenance';worker.state=task.label+' 중';return;
  }
  if(s.time<job.until)return;
  if(task.refill)cafe.displayRefills=Math.min(3,(cafe.displayRefills??0)+2);
  cafe.maintenance=null;cafe.maintenanceStep=(job.step+1)%tasks.length;cafe.nextMaintenanceAt=s.time+24;
  worker.assignment='cafe-shift';worker.kitchenTool=null;worker.baristaAction=null;worker.state='카페 작업대로 복귀 중';route(worker,worker.home,CAFE.floor);
  return;
 }
 if(s.time<(cafe.nextMaintenanceAt??CAFE_OPEN_AT)||ready.length<2)return;
 const workers=ready.filter(e=>e.role==='커피숍 알바생'&&!e.baristaAction&&(e.shiftEnd==null||e.shiftEnd-s.time>25));
 if(!workers.length)return;
 const step=cafe.maintenanceStep??0,task=tasks[step];
 const delivery=s.basementDeliveries.find(d=>d.id==='cafe-freight');
 if(task.refill&&!LOADING_BAY.cafeGroups[0].some(index=>delivery?.boxes[index]==='stored')){
  cafe.maintenanceStep=(step+1)%tasks.length;return;
 }
 const worker=workers[(cafe.maintenanceRuns??0)%workers.length];
 cafe.maintenanceRuns=(cafe.maintenanceRuns??0)+1;
 cafe.maintenance={worker:worker.id,step,phase:'walking'};
 worker.assignment='cafe-maintenance';worker.state=task.label+'하러 이동 중';route(worker,task.spot,CAFE.floor);
}

function finishCoffeeVisit(s,e){
 const {saved,useDiningDoor}=e.coffeeVisit;e.coffeeVisit=null;e.assignment=saved.assignment;e.state=saved.state;
 route(e,saved.pos,saved.floor,useDiningDoor);
}

function sendCookToRest(e){
 e.assignment='staff-rest';e.kitchenTool=null;e.kitchenAction=null;e.kitchenJob=null;
 const slot=(e.id-42)%4;
 const seat=STAFF_ROOM.rest[slot];
 const [x,z]=STAFF_ROOM.changing[slot];
 e.state='환복 완료 · 바로 뒤 마루 좌석으로 이동 중';
 if(e.floor===STAFF_ROOM.floor&&Math.hypot(e.pos[0]-x,e.pos[1]-z)<.05){
  const aisle=STAFF_ROOM.restCenter[0]+(slot===0?-.26:.26);
  e.path=slot<2?[[aisle,7.5],[aisle,seat[1]],[...seat]]:[[...seat]];
 }else route(e,seat,STAFF_ROOM.floor);
}

function beginStaffChanging(s,e,departing=false,restAfter=false){
 e.assignment='staff-changing';e.coffeeVisit=null;e.coffeeCup=false;e.kitchenTool=null;e.kitchenAction=null;e.kitchenJob=null;e.restroom=null;e.meal=null;e.carrying=null;
 e.changingJob={phase:'walking',departing,restAfter};
 e.state=departing?'탈의실로 이동 · 퇴근 환복':'탈의실로 이동 · 출근 환복';
 route(e,e.role==='영양사'?DIETITIAN_OFFICE.changing:STAFF_ROOM.changing[(e.id-42)%4],3);
}
function tickStaffChanging(s){
 for(const e of s.employees){
  const job=e.changingJob;if(!job||!e.visible||e.elevatorRide||e.path.length)continue;
  if(job.phase==='walking'){job.phase='changing';job.until=s.time+6;e.state=job.departing?'사복으로 갈아입는 중':'조리복으로 갈아입는 중';continue;}
  if(s.time<job.until)continue;
  e.casualClothes=job.departing;e.changingJob=null;e.assignment=null;
  if(job.restAfter&&s.mode==='working'&&s.time<COOK_SHIFT_END)sendCookToRest(e);
  else if(job.departing){e.earlyDeparture=true;e.state='퇴근 중';route(e,ENTRY,0);}
  else {e.state='출근 중';route(e,e.home,3);}
 }
}
function tickCookMeal(s,e){
 if(!e.visible||e.casualClothes)return false;
 if(s.time>=COOK_MEAL_AT&&s.time<COOK_MEAL_END){
  if(e.assignment!=='cook-meal'){
   if(e.coffeeVisit)finishCoffeeVisit(s,e);
   e.assignment='cook-meal';e.kitchenJob=null;e.kitchenAction=null;e.kitchenTool=null;
   e.meal={tray:true,utensils:true,foods:4};e.state='배식 전 식사 자리로 이동 중';
   route(e,CAFETERIA_SEATS[CAFETERIA_STAFF_MEAL_SEATS[e.id-42]],CAFETERIA.floor);
  }else if(!e.path.length&&!e.elevatorRide)e.state='배식 전 점심 식사 중';
  return true;
 }
 if(e.assignment==='cook-meal'){
  e.assignment=null;e.meal=null;e.state='점심 식사 완료 · 조리실 복귀 중';
  if(!startCoffeeVisit(s,e,{pos:[...e.home],floor:CAFETERIA.floor},true))route(e,e.home,CAFETERIA.floor);
  return true;
 }
 return false;
}

function tickKitchenDeliveryReceipt(s,e){
 if(e.role!=='영양사'||!e.visible||e.floor!==CAFETERIA.floor||e.elevatorRide)return false;
 const delivery=s.basementDeliveries.find(batch=>batch.id==='kitchen-freight');
 const receipt=delivery?.receipt;
 const needsUniform=e.casualClothes&&!e.afternoonJob;
 if(!receipt||receipt.phase==='placing'||receipt.phase==='stored'){
  if(!needsUniform)return false;
  if(e.path.length)return true;
  if(receipt?.phase==='placing'||!receipt&&['예정','하역 중'].includes(delivery?.status)){
   e.state='식자재 영수증 도착 대기 중';return true;
  }
  beginStaffChanging(s,e);return true;
 }
 if(e.path.length&&!(receipt.phase==='waiting'&&e.state==='출근 중'))return e.assignment==='kitchen-delivery-receipt';
 if(receipt.phase==='waiting'){
  receipt.phase='collecting';e.assignment='kitchen-delivery-receipt';e.kitchenJob=null;e.kitchenTool=null;e.kitchenAction=null;
  e.state='식자재 영수증 받으러 이동 중';route(e,KITCHEN_DELIVERY_RECEIPT.pickup,CAFETERIA.floor);
 }else if(receipt.phase==='collecting'){
  receipt.phase='carrying';e.carrying='영수증';e.state='식자재 영수증을 영양사실로 옮기는 중';
  route(e,KITCHEN_DELIVERY_RECEIPT.officeDrop,CAFETERIA.floor);
 }else if(receipt.phase==='carrying'){
  receipt.phase='stored';e.carrying=null;e.assignment=null;e.state='식자재 영수증 보관 완료';
  log(s,'영양사 · 아침 식자재 영수증을 사무실에 보관했습니다.');
  if(needsUniform)beginStaffChanging(s,e);
 }
 return true;
}

function tickKitchen(s){
 const staff=s.employees.filter(e=>e.cafeteria);
 for(const e of staff){
  if(e.changingJob||['kitchen-freight','cardboard-recycling'].includes(e.assignment))continue;
  if(tickKitchenDeliveryReceipt(s,e))continue;
  const freight=s.basementDeliveries?.[0];
  if(e.role!=='영양사'&&freight&&freight.status!=='지나간 일정'&&
     freightGroups(freight).some((group,i)=>i%4===e.id-42&&group.some(box=>freight.boxes[box]!=='stored'))){
   if(e.visible&&e.floor===3&&!e.path.length)e.state='식자재 배송 대기';
   continue;
  }
  if(tickCookMeal(s,e))continue;
  if(tickCafeteriaAfternoon(s,e))continue;
  if(e.coffeeVisit)continue;
  if(!e.visible||e.floor!==3||e.elevatorRide||e.state==='출근 중'||e.path.length)continue;
  const index=e.id-42,flow=KITCHEN_WORKFLOWS[index];
  if(!flow)continue;
  if(!e.kitchenJob||e.kitchenJob.day!==s.day)e.kitchenJob={day:s.day,step:0,phase:'ready'};
  const job=e.kitchenJob;
  if(job.phase==='working'&&s.time<job.until)continue;
  if(s.time>=400){
   if(s.lunch?.status==='done'&&e.role!=='영양사'){
    const cleanup=[
     {spot:flow[3].spot,task:'배식대 닦기·잔반 정리 중',tool:'wash'},
     {spot:[-16,-7.4],task:'식기·조리도구 세척 중',tool:'wash'},
     ...CAFETERIA_CLEANING_SPOTS.flatMap((spot,table)=>table%4===index?[{spot,task:`${table+1}번 원형 테이블 주변 청소 중`,tool:'mop'}]:[]),
     {spot:flow[1].spot,task:'조리대 세척·마감 위생 점검 중',tool:'wash'},
    ];
    if(!['cleaning','cleanup-walking'].includes(job.phase)){job.cleanupIndex=0;job.phase='cleanup-walking';route(e,cleanup[0].spot,3);}
    const task=cleanup[job.cleanupIndex??0];
    if(job.phase==='cleanup-walking'&&!e.path.length){job.phase='cleaning';job.until=s.time+10;}
    if(job.phase==='cleaning'&&s.time>=job.until){job.cleanupIndex=((job.cleanupIndex??0)+1)%cleanup.length;job.phase='cleanup-walking';route(e,cleanup[job.cleanupIndex].spot,3);}
    e.state=job.phase==='cleaning'?task.task:'청소 구역으로 이동 중';
    e.kitchenTool=task.tool;e.kitchenAction=job.phase==='cleaning'?task.tool:null;continue;
   }
   const target=index===4?[9.3,-5.5]:flow[3].spot;
   const task=index===4?'배식·위생·알레르기 정보 확인 중':s.time<480?'음식 배식·보충 중':'배식대 정리·세척 중';
   if(job.phase!=='serving'){job.phase='serving';route(e,target,3);e.state=task+' · 이동 중';}
   else {e.state=task;e.kitchenTool=index===4?'clipboard':'ladle';e.kitchenAction=index===4?'inspect':'serve';}
   continue;
  }
  if(job.phase==='walking'){
   job.phase='working';job.until=s.time+8+(index%3)*2;
   e.state=flow[job.step].task;e.kitchenTool=flow[job.step].tool;e.kitchenAction=flow[job.step].tool;
  }else{
   if(job.phase==='working')job.step=(job.step+1)%flow.length;
   const station=flow[job.step];
   if(staff.some(other=>other!==e&&other.kitchenJob?.phase==='working'&&Math.hypot(other.pos[0]-station.spot[0],other.pos[1]-station.spot[1])<.8)){e.state='조리 작업대 사용 대기';continue;}
   job.phase='walking';e.kitchenAction=null;e.kitchenTool=station.tool;e.state=station.task.replace(' 중',' 준비 · 이동 중');route(e,station.spot,3);
  }
 }
}
