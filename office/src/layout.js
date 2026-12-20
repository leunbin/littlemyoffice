export const CAFETERIA={floor:3,kitchenDepth:26/3,kitchenBoundary:-13+26/3,tables:[[-12,2.55],[-5.8,2.55],[.3,2.55],[-9.7,8.95],[-3.25,8.95]],tableRadius:1.36,staffSpots:[[-12,-8],[-6,-8],[0,-8],[6,-8],[13,-7]],pickup:[-16,-2.5],serving:[[-12,-2.5],[-6,-2.5],[0,-2.5],[6,-2.5]]};
export const LOADING_BAY={
  floor:3,door:[30,2.8],width:2.6,truckRearX:32.4,
  kitchenStock:CAFETERIA.staffSpots.slice(0,4),
  kitchenDrop:[[11.35,-3.25],[12.65,-3.25],[16.15,-3.25],[17.45,-3.25]],
  kitchenGroups:[[0,1,2],[3,4,5],[6,7],[8,9]],
  cafeGroups:[[0,1],[2,3],[4,5],[6,7]],
  cafeStock:[[20.1,4.45],[21.4,4.45],[25.2,4.45],[26.5,4.45]],
  cafeStorage:[[27.35,11.43],[28.25,11.43],[29.15,11.43],[25.46,11.63]],
  cafeStockLabels:['팬트리','냉장고','냉동고','상품 매대'],
  cardboard:[12.65,-2.05],
  cafeCardboard:[27.85,4.45],
  recycling:[31.55,-1.35],
};
export const TRAY_RETURN=[[.8,11.85],[2.2,11.85],[3.6,11.85]];
const atTrayReturn=([x,z])=>x>=.8&&x<=3.6&&z===11.85;
export const CAFE_OPEN_AT=120;
export const STAFF_ROOM={floor:3,bounds:{left:-17.8,right:-14,front:5.4,back:12.8},door:[-14,8.5],changing:[[-16.7,6.8],[-15.5,6.8],[-16.7,7.6],[-15.5,7.6]],restCenter:[-16,8.67],rest:[[-16.86,9.3],[-15.14,9.3],[-16.86,8.04],[-15.14,8.04]]};
const cafeteriaSeatAngles=Array.from({length:8},(_,i)=>i*Math.PI/4);
const aroundTable=([x,z],angle,radius)=>[x+Math.sin(angle)*radius,z-Math.cos(angle)*radius];
export const CAFETERIA_SEATS=CAFETERIA.tables.flatMap(table=>cafeteriaSeatAngles.map(angle=>aroundTable(table,angle,1.74)));
export const CAFETERIA_STAFF_MEAL_SEATS=[0,2,4,6,1];
export function cafeteriaSeatTable(index){return CAFETERIA.tables[Math.floor(index/cafeteriaSeatAngles.length)];}
export const CAFETERIA_CLEANING_SPOTS=CAFETERIA.tables.map(([x,z])=>[x,z-2.23]);
const receiptTable=CAFETERIA.tables[2];
export const KITCHEN_DELIVERY_RECEIPT={
  table:aroundTable(receiptTable,Math.PI/8,1.08),
  pickup:aroundTable(receiptTable,Math.PI/8,2.23),
  officeDrop:[13,-9.63],desk:[13.42,-10.52],
};

function cafeteriaSeatExit([x,z]){
  const matches=([sx,sz])=>Math.hypot(sx-x,sz-z)<.05;
  const index=CAFETERIA_SEATS.findIndex(matches);
  const cleaningIndex=CAFETERIA_CLEANING_SPOTS.findIndex(matches);
  if(index<0&&cleaningIndex<0)return null;
  const table=index<0?CAFETERIA.tables[cleaningIndex]:cafeteriaSeatTable(index);
  let seat=index<0?0:index%cafeteriaSeatAngles.length;
  if(seat>4)seat-=8;
  const path=[aroundTable(table,seat*Math.PI/4,2.23)];
  while(seat!==0){
    seat-=Math.sign(seat);
    path.push(aroundTable(table,seat*Math.PI/4,2.23));
  }
  const [tx,tz]=table;
  if(tz<5)return [...path,[tx,-1]];
  const lane=tx<-6?-8.9:-2.75;
  return [...path,[tx,5.7],[lane,5.7],[lane,-1]];
}
const cafeTables=[[13.45,5.8],[16.25,5.8],[16.25,7.65]];
export const CAFE={floor:3,bounds:{left:18,right:30,front:5.4,back:12.8},entry:[23.3,4.6],customerAisleZ:9.1,staffAisleZ:11.63,staffExitX:18.65,queueStart:[24.75,8.6],queueSpacing:-.65,order:[22.7,9.25],pickup:[24.65,9.25],staff:[[22.55,11.63],[24,11.63],[25.5,11.63]],tables:cafeTables,seats:cafeTables.flatMap(([x,z])=>[[x-.85,z],[x+.85,z]])};
export const CAFE_STOCKROOM={left:26.72,right:29.94,front:9.58,back:12.8,doorZ:CAFE.staffAisleZ,doorWidth:1.35};
export const CAFE_BAR={left:19.35,right:26.6,front:9.58,back:10.82,returnFront:8.23};
export const DIETITIAN_OFFICE={floor:3,bounds:{left:10.5,right:17.8,back:-12.8,front:CAFETERIA.kitchenBoundary},desk:[13,-10.7],seat:[13,-11.95],door:[14.5,CAFETERIA.kitchenBoundary],kitchenDoor:[10.5,-8.55],kitchenDoorWidth:2,staffPassage:{left:7.55,right:10.5,center:9.025},changing:[16.5,-11]};
export const KITCHEN_WORKFLOWS=[
  [{spot:[-16,-9.7],task:'냉장고에서 식재료 꺼내는 중',tool:'ingredients'}, {spot:[-12,-7.1],task:'식재료 세척·손질 중',tool:'knife'}, {spot:[-12,-9.5],task:'솥에 재료 넣고 볶는 중',tool:'ladle'}, {spot:[-12,-5.15],task:'완성 음식 배식통에 담는 중',tool:'food'}],
  [{spot:[-14,-9.7],task:'쌀·국 재료 꺼내는 중',tool:'ingredients'}, {spot:[-6,-7.1],task:'쌀 씻기·국 재료 손질 중',tool:'knife'}, {spot:[-6,-9.5],task:'밥 짓기·국 끓이는 중',tool:'ladle'}, {spot:[-6,-5.15],task:'밥·국 배식 준비 중',tool:'food'}],
  [{spot:[-16,-9.7],task:'반찬 재료 꺼내는 중',tool:'ingredients'}, {spot:[0,-7.1],task:'채소 썰기·반찬 준비 중',tool:'knife'}, {spot:[0,-9.5],task:'반찬 볶기·조리 중',tool:'ladle'}, {spot:[0,-5.15],task:'완성 반찬 배식통에 담는 중',tool:'food'}],
  [{spot:[8.7,-9.9],task:'조리도구 세척 중',tool:'wash'}, {spot:[6,-7.1],task:'식재료 세척·손질 중',tool:'knife'}, {spot:[6,-9.5],task:'반찬 조리·불 조절 중',tool:'ladle'}, {spot:[6,-5.15],task:'반찬 배식 준비 중',tool:'food'}],
  [{spot:[-14,-9.7],task:'식재료 입고·보관 상태 검수 중',tool:'clipboard'}, {spot:[0,-7.1],task:'전처리 위생 점검 중',tool:'clipboard'}, {spot:[6,-9.5],task:'조리 온도·영양 검수 중',tool:'clipboard'}, {spot:[13,-7],task:'식단·알레르기 정보 확인 중',tool:'clipboard'}],
];
export const STOCKROOM={floor:0,bounds:{left:8.3,right:17.8,front:3.5,back:12.6},door:[12,3.5],doorWidth:1.5,shelfXs:[10.6,13.2,15.8],spots:[[10.6,10.3],[13.2,10.3],[15.8,10.3]]};
export const DOCUMENT_STATION={
 cabinets:[{position:[-16.5,-3.3],spot:[-15.45,-3.3]},{position:[-16.5,-1.9],spot:[-15.45,-1.9]}],
 copier:{position:[-16.5,-.1],spot:[-15.05,-.1]},
 facing:Math.PI/2,
};
export const TEAM_CENTERS = [-6,0,6];
export const TEAM_BAYS=TEAM_CENTERS;
export const TEAM_PREFERRED_FLOORS=[0,0,2,1,1,1,2,0];
export function teamBaysForFloor(floor){
  if(floor===3)return [];
  const extra=floor===0||floor===4?[{x:12,zOffset:0}]:floor===1?[{x:12,zOffset:14}]:[];
  return [...TEAM_BAYS.map(x=>({x,zOffset:0})),...extra];
}
export function allocateDepartments(departments){
  const bays=[0,1,2,3,4].map(teamBaysForFloor),used=bays.map(()=>new Set());
  return departments.map((department,index)=>{
    const preferred=department.floor??TEAM_PREFERRED_FLOORS[index];
    const floor=used[preferred]&&used[preferred].size<bays[preferred].length?preferred:used.findIndex((slots,floor)=>slots.size<bays[floor].length);
    if(floor<0)throw new Error('모든 업무 공간이 사용 중입니다. 업무 층 또는 팀 공간을 확장해 주세요.');
    const preferredBay=department.bay;
    const slot=floor===preferred&&bays[floor][preferredBay]&&!used[floor].has(preferredBay)?preferredBay:bays[floor].findIndex((_,i)=>!used[floor].has(i));
    const bay=bays[floor][slot],capacity=TEAM_SEATS.length;
    if(!department.names?.length||department.names.length>capacity)throw new Error(`${department.name}: 이 업무 공간은 팀장 포함 ${capacity}명까지 수용합니다.`);
    used[floor].add(slot);
    return {dept:index,floor,...bay,capacity};
  });
}
export const ROOMS = [{x:-12,name:'회의실 A'},{x:-4,name:'회의실 B'},{x:4,name:'대표실'},{x:12,name:'탕비실'}];
export const ENTRANCE_HALL={bounds:{left:18,right:30,front:-6,back:12.8},companyDoor:[18,.2],streetDoor:[30,7],liftX:23.3,liftXs:[21.3,25.3],accessX:28.3};
// The pantry partition begins at the outside edge of the main entrance jamb.
const pantryFront=ENTRANCE_HALL.companyDoor[1]+4.8/2+.14;
export const DINING_LOUNGE={left:5.65,right:CAFE.bounds.left,front:pantryFront,back:CAFE.bounds.back};
export const CAFE_DINING_DOOR={x:DINING_LOUNGE.left,z:CAFE.customerAisleZ,width:1.65,approachX:DINING_LOUNGE.left-.8,entry:[CAFE.bounds.left+.65,CAFE.customerAisleZ]};
export const PANTRY_ROOM={left:18,right:30,front:pantryFront,back:ENTRANCE_HALL.bounds.back,depth:7,floorWidth:8,centerX:23,furnitureCenterZ:8.8,scale:1,doorX:20,doorWidth:2.8};
export const ENTRY = [...ENTRANCE_HALL.streetDoor];
export function elevatorDoor(index=0){return [ENTRANCE_HALL.liftXs[index],ENTRANCE_HALL.bounds.front];}
export function elevatorLanding(floor,index=0){return [ENTRANCE_HALL.liftXs[index],-4.4];}
export function elevatorQueuePoint(index,slot=0){return [ENTRANCE_HALL.liftXs[index]+(slot%4-1.5)*.6,-4.8+Math.floor(slot/4)*.65];}
function hallAccessPath([x,z],floor){
 if(floor!==0&&floor!==3&&z>1.5){
  const lane=x>24?27:20;
  return [[lane,z],[lane,5.4],[PANTRY_ROOM.doorX,5.4],[PANTRY_ROOM.doorX,.2]];
 }
 return z>1.5?[[ENTRANCE_HALL.accessX,z],[ENTRANCE_HALL.accessX,.2]]:[[x,.2]];}
// Persistent floor IDs keep the original executive office and basement saves valid.
export const FLOOR_ORDER=[0,1,4,2,3];
export const floorLevel=floor=>[0,1,3,-1,2][floor];
export const LOBBY = {floor:0,dividerX:18,reception:[23,10],staff:[23,11.2],waiting:[23,8.4],delivery:[28.1,6.25],door:[18,.2],elevator:elevatorLanding(0),elevatorWall:elevatorDoor(0),loungeCenter:[23,4.6],loungeSpots:[[21.8,4.6],[23,4.6],[24.2,4.6]],welcome:[25.6,6.2]};
export const LOBBY_DELIVERY={pickup:[[26,6.8],[26.65,6.8],[27.3,6.8],[27.95,6.8]],parcelStack:[26.85,5.45],supplyStack:[28.55,5.45]};
export const ACTIVITY_VENUES={
 project:{name:'프로젝트룸',floor:1,spots:[[2,6],[3.3,6],[4.7,6],[6,6],[2.3,9.3],[5.7,9.3]]},
 strategy:{name:'STRATEGY LOUNGE',floor:2,spots:[[4.4,-7],[4.5,-6],[7.5,-6],[7.8,-8]]},
};
export const TOUR_STOPS=[
  {floor:0,name:'1층 로비·안내 데스크',position:[26,6.2]},
  {floor:0,name:'1층 영업·인사 업무 공간',position:[2,.7]},
  {floor:1,name:'2층 기획·디자인 UX 스튜디오',position:[0,.7]},
  {floor:4,name:'3층 개발센터',position:[4,1]},
  {floor:2,name:'4층 회장실',position:[3.2,4.4]},
  {floor:2,name:'4층 정원',position:[12.1,-2.6]},
];
export const RESTROOMS=[{name:'남자 화장실',sign:'MEN',x:-15.6,z:-6,color:'#95aabb'},{name:'여자 화장실',sign:'WOMEN',x:-15.6,z:-10.2,color:'#be9bad'}];
export const TEAM_SEATS = [
  {offset:[-1.2,-8.1],facing:0},{offset:[1.2,-8.1],facing:0},
  {offset:[-1.2,-4.1],facing:Math.PI},{offset:[1.2,-4.1],facing:Math.PI},
  {offset:[0,-11],facing:0},
];
export const ROOM_SEATS = ROOMS.slice(0,2).map(r=>[[r.x-1.75,6],[r.x+1.75,6],[r.x-1.75,8],[r.x+1.75,8],[r.x,9.8],[r.x,4.9]]);
export const BOARDROOM={name:'대회의실',x:-8.25,bounds:{left:-16,right:-.5,front:3.5,back:12.5},door:[-2.3,3.5],visitor:[-2.3,4.4],table:[-8.2,8]};
export const BOARDROOM_SEATS=[[-14.7,8],...[-12.6,-10.4,-8.2,-6,-3.8].flatMap(x=>[[x,5.9],[x,10.1]]),[-1.7,8]];
export const CHAIRMAN_OFFICE={name:'회장실',bounds:{left:.5,right:17.6,front:3.5,back:12.5},door:[3.2,3.5],reception:[4.9,7.5],desk:[12.4,9.1]};
// On the product and engineering floors room A faces the east team bays.
const EAST_SEATS=ROOM_SEATS[0].map(([x,z])=>[x+24,z]);
export function meetingSeatsForFloor(floor,room=0){
 if(floor===2)return BOARDROOM_SEATS;
 return (floor===1||floor===4)&&room===0?EAST_SEATS:ROOM_SEATS[room];
}
export function meetingRoomForFloor(floor,room=0){
 if(floor===2)return BOARDROOM;
 const upper=floor===1||floor===4;
 const x=upper&&room===0?12:ROOMS[room].x;
 const name=upper?(floor===1?['시안 리뷰룸','기획 회의실']:['기술 검토실','개발 회의실'])[room]:ROOMS[room].name;
 return {x,name,bounds:{left:x-3.8,right:x+3.8,front:3.5,back:11.3},door:[x+2.6,3.5],visitor:[x,4.9]};
}
export function meetingRoomName(floor,room=0){return meetingRoomForFloor(floor,room).name;}
export const CEO_HOME = [12.4,10.5];
export const CEO_RECEIPT_SPOT = [14.9,7.3];
export const PANTRY_SPOTS = [[10.5,6.1],[12,6.1],[13.5,6.1],[10.5,8.8],[12,8.8],[13.5,8.8]];
export function pantryPositionForFloor([x,z],floor){
  if(floor===0)return [x-8,z];
  // Fit the kitchen run against the original rear wall, allowing for shelf depth.
  const targetZ=z>=9.8?z+PANTRY_ROOM.back-.05-11.175:PANTRY_ROOM.furnitureCenterZ+(z-7.4)*PANTRY_ROOM.scale;
  return [PANTRY_ROOM.centerX+(x-12)*PANTRY_ROOM.scale,targetZ];
}
export function pantrySpotsForFloor(floor){return PANTRY_SPOTS.map(point=>pantryPositionForFloor(point,floor));}
function restroomAt([x,z]){return RESTROOMS.find(room=>x>=room.x-1.8&&x<=room.x+1.85&&Math.abs(z-room.z)<1.94);}
function inCafe([x,z]){
  const front=x<CAFE.bounds.left?DINING_LOUNGE.front:CAFE.bounds.front;
  return x>=DINING_LOUNGE.left&&x<=CAFE.bounds.right&&z>=front&&z<=CAFE.bounds.back;
}
function inCafeStockroom([x,z]){const {left,right,front,back}=CAFE_STOCKROOM;return x>left&&x<right&&z>=front&&z<=back;}
function behindCafeBar([x,z]){return x>=CAFE_BAR.left&&x<=CAFE_STOCKROOM.left&&z>=CAFE_BAR.back;}
function cafeAislePath([x,z]){
  if(x<CAFE.bounds.left){
    const seat=CAFE.seats.findIndex(([seatX,seatZ])=>x===seatX&&z===seatZ);
    if(seat<0)return [[x,CAFE.customerAisleZ]];
    const sideX=x+(seat%2===0?-.38:.38);
    return [[sideX,z],[sideX,CAFE.customerAisleZ]];
  }
  if(inCafeStockroom([x,z])){
    const {left,doorZ}=CAFE_STOCKROOM;
    return [[x,doorZ],[left,doorZ],[CAFE.staffExitX,doorZ],[CAFE.staffExitX,CAFE.customerAisleZ]];
  }
  if(behindCafeBar([x,z]))return [[x,CAFE.staffAisleZ],[CAFE.staffExitX,CAFE.staffAisleZ],[CAFE.staffExitX,CAFE.customerAisleZ]];
  if(x>CAFE_BAR.right){
    return [[27.05,z],[27.05,7.5],[24.8,7.5],[24.8,CAFE.customerAisleZ]];
  }
  if(z===CAFE.customerAisleZ)return [[x,z]];
  if(x<CAFE_BAR.left)return [[CAFE.staffExitX,z],[CAFE.staffExitX,CAFE.customerAisleZ]];
  return [[x,CAFE.customerAisleZ]];
}
function cafeExitPath(point){return [...cafeAislePath(point),[CAFE.entry[0],CAFE.customerAisleZ],[CAFE.entry[0],CAFE.bounds.front],[...CAFE.entry]];}
function accessPath([x,z],floor) {
  if(floor===2&&z>=3.5&&x>=-16&&x<=17.6){
    if(x<0){
      const [doorX,doorZ]=BOARDROOM.door;
      if(z<5)return [[x,4.6],[doorX,4.6],[doorX,doorZ],[doorX,0]];
      const aisle=x<-14?-15.4:x>-2.5?-.95:null;
      if(aisle!=null)return [[aisle,z],[aisle,4.6],[doorX,4.6],[doorX,doorZ],[doorX,0]];
      if(z<8)return [[x,4.8],[doorX,4.8],[doorX,doorZ],[doorX,0]];
      return [[x,11.2],[-.95,11.2],[-.95,4.6],[doorX,4.6],[doorX,doorZ],[doorX,0]];
    }
    const [doorX,doorZ]=CHAIRMAN_OFFICE.door;
    if(z<5)return [[x,4.4],[doorX,4.4],[doorX,doorZ],[doorX,0]];
    const aisle=x<8?1.4:16.5;
    return [[aisle,z],[aisle,4.4],[doorX,4.4],[doorX,doorZ],[doorX,0]];
  }
  if(floor===CAFE.floor&&inCafe([x,z]))return [...cafeExitPath([x,z]),[CAFE.entry[0],.2],[18,.2],[16.6,.2],[16.6,-1]];
  if(x>=ENTRANCE_HALL.bounds.left)return [...hallAccessPath([x,z],floor),[18,.2],[16.6,.2],[16.6,floor===3?-1:0]];
  if(floor===3){
    if(atTrayReturn([x,z]))return [[3,z],[3,-1]];
    if(x>=STAFF_ROOM.bounds.left&&x<=STAFF_ROOM.bounds.right&&z>=STAFF_ROOM.bounds.front&&z<=STAFF_ROOM.bounds.back){
      const aisleX=z>=7.9?STAFF_ROOM.restCenter[0]:-15;
      return [[aisleX,z],[aisleX,STAFF_ROOM.door[1]],[...STAFF_ROOM.door],[-13.4,STAFF_ROOM.door[1]],[-13.4,5.15],[-8.9,5.15],[-8.9,-1]];
    }
    if(x>DIETITIAN_OFFICE.bounds.left&&z<CAFETERIA.kitchenBoundary)return [[14.5,z],[14.5,-5.2],[14.5,-1]];
    if(z<CAFETERIA.kitchenBoundary){
      const side=z>-7.5&&x<DIETITIAN_OFFICE.staffPassage.left?x+2.35:x;
      const aisle=DIETITIAN_OFFICE.staffPassage.center;
      return [[side,z],[side,-8.55],[aisle,-8.55],[aisle,-1]];
    }
    const seatExit=cafeteriaSeatExit([x,z]);
    if(seatExit)return seatExit;
    if(z<0)return [[x,-1]];
    if(x>14)return [[15.5,z],[15.5,-1]];
    const lane=[-14.45,-8.9,-2.75,3].reduce((a,b)=>Math.abs(b-x)<Math.abs(a-x)?b:a);
    return z<5.7?[[lane,z],[lane,-1]]:[[x,5.7],[lane,5.7],[lane,-1]];
  }
  if(floor===STOCKROOM.floor&&x>=STOCKROOM.bounds.left&&x<=STOCKROOM.bounds.right&&z>=STOCKROOM.bounds.front&&z<=STOCKROOM.bounds.back)return [[x,9.5],[STOCKROOM.door[0],9.5],[...STOCKROOM.door],[STOCKROOM.door[0],1.5],[STOCKROOM.door[0],0]];
  if(x<-14&&z>-4.05&&z<1.6)return [[-15.05,z],[-15.05,1.5],[-11.8,1.5],[-11.8,0]];
  const restroom=restroomAt([x,z]);
  if(restroom)return [[restroom.x+.25,z],[restroom.x+.25,restroom.z],[restroom.x+1.75,restroom.z],[-13.1,restroom.z],[-13.1,-2.4],[-11.8,-2.4],[-11.8,0]];
  if(floor===LOBBY.floor&&Math.hypot(x-LOBBY.staff[0],z-LOBBY.staff[1])<0.4)return [[10.7,z],[10.7,0]];
  if(floor===LOBBY.floor&&x>=LOBBY.dividerX&&z<3)return [[x,0]];
  if(z < -1){
    const bays=teamBaysForFloor(floor).filter(bay=>bay.zOffset===0);
    const bay=bays.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a),cx=bay.x;
    // Side aisles fit between the enlarged desktops and the thin dividing walls.
    const side=cx+(x<cx?-2.65:2.65);
    const seat=TEAM_SEATS.find(s=>Math.abs(z-s.offset[1])<.2&&Math.abs(x-cx-s.offset[0])<.85);
    const exitZ=seat?z-Math.cos(seat.facing)*.4:z;
    return [[x,exitZ],[side,exitZ],[side,0]];
  }
  if(z > 3){const r=ROOMS.reduce((a,b)=>Math.abs(b.x-x)<Math.abs(a.x-x)?b:a);const side=r.x+(x<r.x?-2.8:2.8);return [[side,z],[side,4.5],[r.x+2.6,4.5],[r.x+2.6,0]];}
  return [[x,0]];
}
export function planRoute(from,to,floor,useCafeDiningDoor=false){
  if(floor===LOADING_BAY.floor){
    const [x,z]=LOADING_BAY.door;
    const fromOutside=from[0]>x,toOutside=to[0]>x;
    if(fromOutside&&toOutside)return [[...to]];
    if(fromOutside!==toOutside){
      const sill=[x,z],inside=[x-1,z],outside=[x+.85,z];
      return fromOutside
        ? [outside,sill,inside,...planRoute(inside,to,floor)]
        : [...planRoute(from,inside,floor),sill,outside,[...to]];
    }
  }
  if(floor===CAFETERIA.floor&&atTrayReturn(from)&&atTrayReturn(to))return [[...to]];
  if(floor===CAFE.floor){
    const fromInside=inCafe(from),toInside=inCafe(to);
    const onApron=p=>p[0]>=CAFE.bounds.left&&p[0]<=CAFE.bounds.right&&p[1]>=ENTRANCE_HALL.bounds.front&&p[1]<CAFE.bounds.front;
    if(fromInside&&toInside){
      const staffArea=p=>behindCafeBar(p)||inCafeStockroom(p);
      if(staffArea(from)&&staffArea(to))return [[from[0],CAFE.staffAisleZ],[to[0],CAFE.staffAisleZ],[...to]];
      return [...cafeAislePath(from),...cafeAislePath(to).reverse(),[...to]];
    }
    if(fromInside||toInside){
      const outside=fromInside?to:from,inside=fromInside?from:to;
      if(useCafeDiningDoor&&outside[0]<CAFE.bounds.left){
        const {x,z,approachX}=CAFE_DINING_DOOR;
        const dining=[approachX,z],lounge=CAFE_DINING_DOOR.entry,door=[x,z];
        const insidePath=cafeAislePath(inside);
        return fromInside
          ? [...insidePath,lounge,door,dining,...planRoute(dining,outside,floor)]
          : [...planRoute(outside,dining,floor),door,lounge,...insidePath.reverse(),[...inside]];
      }
      const approach=onApron(outside)?[[...CAFE.entry]]:planRoute(outside,CAFE.entry,floor);
      const points=[...approach,...cafeExitPath(inside).reverse(),[...inside]];
      return fromInside?[...points.reverse(),[...outside]]:points;
    }
    if(onApron(from)&&onApron(to))return [[...to]];
  }
  if(from[0]>=18&&to[0]>=18){
    const points=[...hallAccessPath(from,floor),...hallAccessPath(to,floor).reverse(),[...to]];let previous=from;
    return points.filter(p=>{if(Math.hypot(p[0]-previous[0],p[1]-previous[1])<.01)return false;previous=p;return true;});
  }
  if(floor===3&&from[1]<CAFETERIA.kitchenBoundary&&to[1]<CAFETERIA.kitchenBoundary){
    const inOffice=p=>p[0]>DIETITIAN_OFFICE.bounds.left;
    if(inOffice(from)&&inOffice(to))return [[14.5,from[1]],[14.5,to[1]],[...to]];
    if(inOffice(from)!==inOffice(to)){
      const officePoint=inOffice(from)?from:to,kitchenPoint=inOffice(from)?to:from;
      const [doorX,doorZ]=DIETITIAN_OFFICE.kitchenDoor;
      const kitchenPath=accessPath(kitchenPoint,floor).slice(0,-2);
      const officeToKitchen=[[14.5,officePoint[1]],[14.5,doorZ],[doorX+.8,doorZ],[doorX,doorZ],[doorX-.8,doorZ],...kitchenPath.reverse(),[...kitchenPoint]];
      return inOffice(from)?officeToKitchen:[...officeToKitchen.slice(0,-1).reverse(),[...officePoint]];
    }
  }
  if(floor===3&&from[0]<=10.5&&to[0]<=10.5&&from[1]<CAFETERIA.kitchenBoundary&&to[1]<CAFETERIA.kitchenBoundary){
    return [...accessPath(from,floor).slice(0,-2),...accessPath(to,floor).slice(0,-2).reverse(),[...to]];
  }
  const fromRestroom=restroomAt(from),toRestroom=restroomAt(to);
  if(fromRestroom&&fromRestroom===toRestroom)return [[fromRestroom.x+.25,from[1]],[fromRestroom.x+.25,to[1]],[...to]];
  // Room doors, the lobby entrance and its privacy screen are real route waypoints.
  const outgoing=accessPath(from,floor),incoming=accessPath(to,floor);
  const fromCorridor=outgoing.at(-1),toCorridor=incoming.at(-1);
  let lobbyPassage=[];
  if(floor===LOBBY.floor&&(fromCorridor[0]>=LOBBY.dividerX)!==(toCorridor[0]>=LOBBY.dividerX)){
    lobbyPassage=[[18.6,.2],[18,.2],[16.6,.2]];
    if(fromCorridor[0]<LOBBY.dividerX)lobbyPassage.reverse();
  }
  const points=[...outgoing,...lobbyPassage,...incoming.reverse(),[...to]];let previous=from;
  return points.filter(p=>{if(Math.hypot(p[0]-previous[0],p[1]-previous[1])<0.01)return false;previous=p;return true;});
}
