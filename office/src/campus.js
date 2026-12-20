// Furnish the edges of the circulation spine. Keep z=-1.6..1.6 and
// the pantry approach at x=20 clear on all office floors.
export function campus({floor,box,cylinder,chair,plant,label,pendant,glass}){
 const creative=floor===1, engineering=floor===4;
 const accent=creative?'#99688c':engineering?'#44797e':'#547065';
 const fabric=creative?'#d2a0b2':engineering?'#7aabab':'#8ba98f';
 const oak='#c99f78',ink='#303e44';
 function bench(x,z,width,color,sign=1){
  box(x,.48,z,width,.46,1.1,oak);
  box(x,.77,z,width,.19,1.1,color);
  box(x,1.12,z-sign*.46,width,.86,.2,color);
  for(const side of [-1,1])box(x+side*(width/2-.1),.93,z,.19,.45,1.12,color);
  for(let i=-1;i<=1;i++)box(x+i*(width-.42)/3,.91,z,(width-.48)/3,.12,.79,color);
 }
 function round(x,z,r){
  cylinder(x,.83,z,r,r,.1,oak);
  cylinder(x,.55,z,.09,.09,.56,ink);
  cylinder(x,.27,z,.32,.34,.08,ink);
 }
 function grow(x,z,w){
  box(x,.55,z,w,.62,.65,'#e5dbcc');
  box(x,.87,z,w-.08,.04,.58,'#765947');
  for(let i=0;i<Math.floor(w);i++)plant(x-w/2+.5+i,z,.65);
 }
 // Material changes, rather than signs on the floor, mark the three zones.
 box(2,.235,.12,31.8,.024,2.6,'#eadbc5');
 for(const z of [-1.08,1.32])box(2,.252,z,31.8,.013,.055,accent);
 for(const x of [-6,0,6,12])box(x,.249,-1.53,2,.018,.65,accent);
 // A social area by the lifts keeps conversations away from the team islands.
 box(24,.225,7.8,11.7,.035,9.8,'#dbbf9d');
 box(23,.256,8.82,6.35,.025,4.55,creative?'#e6d7da':'#c5d7cd');
 bench(24.5,3.55,5.3,fabric);
 for(const x of [23.1,25.8])round(x,4.65,.49);
 plant(21.35,3.8,1.1);
 for(const x of [21.5,23,24.5])pendant(x,8.8,accent);
 for(let x=19;x<=27;x+=.32)box(x,1.72,12.67,.14,3,.12,oak);
 label('MICRO KITCHEN',23,2.98,12.42,ink,.43);
 box(29,.56,8.75,1.08,.56,6.4,ink);
 box(29,1.06,8.75,1.22,.12,6.6,oak);
 for(const z of [6.4,8.7,11]){
  chair(27.95,z,fabric,Math.PI/2);
  box(29,1.14,z,.54,.04,.68,'#e5ebec');
 }
 // Above the central aisle the work bays stay open to daylight.
 if(creative||engineering){
  box(-12,.255,7.85,7.35,.06,9.45,creative?'#e9dccc':'#d0dcd5');
  for(let x=-15.6;x<-8.5;x+=.34)box(x,1.79,12.18,.18,3.08,.18,oak);
  for(const x of [-15.65,-8.35])grow(x,3.55,1.1);
  if(creative){
   label('DESIGN LIBRARY',-12,3.12,11.8,ink,.53);
   for(const x of [-14.55,-12,-9.45]){
    for(const y of [.52,1.34,2.16])box(x,y,11.6,2.45,.09,.74,ink);
    for(let i=0;i<9;i++){
     const h=.4+(i%3)*.09;
     box(x-1+i*.24,.58+h/2,11.52,.19,h,.42,[accent,'#6d929b','#f9e6cc','#b28365'][i%4]);
    }
    box(x,1.76,11.47,1.45,.7,.23,'#efebe5');
    box(x,1.75,11.33,1.05,.5,.05,x===-12?fabric:'#93afa5');
   }
   bench(-12,9.6,4.9,fabric,-1);
   bench(-12,5,4.9,'#869d9b');
   for(const x of [-13.25,-10.75]){round(x,7.3,.82);pendant(x,7.3,ink)}
   // Acoustic pods beside the studio, outside the paths to printers and desks.
   for(const x of [10.75,13.95]){
    box(x,1.78,-10.5,2.86,3.12,.14,accent);
    for(const dx of [-1.37,1.37])box(x+dx,1.78,-8.5,.12,3.12,4.1,oak);
    box(x-.65,1.78,-6.48,1.38,3.12,.07,glass);
    box(x,3.34,-6.48,2.87,.14,.12,ink);
    box(x,1.03,-9.6,2.55,.14,.94,oak);
    chair(x,-8.25,fabric,Math.PI);
    label('FOCUS',x,2.75,-6.36,accent,.33);
   }
   grow(12.35,-5.15,4.7);
  }else{
   // Open demo theatre with terraced seating and a presentation wall.
   box(-12,2.15,11.99,5.75,2.42,.2,ink);
   label('DEMO DAY',-12,2.5,11.8,'#f3ffeb',.78);
   for(let i=0;i<8;i++)box(-14+i*.56,1.65,11.84,.46,.16,.04,i<5?'#6cdacb':'#53747c');
   for(let row=0;row<3;row++){
    const z=4.65+row*1.58,h=1.26-row*.36;
    box(-12,.27+h/2,z,5.9,h,1.56,oak);
    for(let col=0;col<5;col++)box(-14.3+col*1.14,.32+h,z+.26,1,.13,.84,(row+col)%3?accent:'#daa578');
   }
   box(-12,.36,10.13,6.1,.18,1.86,'#9f866c');
   plant(-15.16,10.7,1.3);
  }
 }else{
  // The fourth floor has a planted terrace and small conversation areas.
  box(12.55,.26,-7.72,6.5,.06,9.45,'#aec09d');
  for(let z=-11.8;z<-3.7;z+=.38)box(12.55,.31,z,5.8,.045,.355,oak);
  grow(12.5,-11.85,5.9);
  bench(12.45,-10.35,4.6,fabric);
  for(const x of [11.4,13.65]){round(x,-8.45,.67);chair(x,-7.2,accent,Math.PI)}
  grow(13,-4.45,4.2);
  label('SKY GARDEN',12.5,2.8,-11.5,accent,.5);
  for(const x of [2.5,5.9])pendant(x,7,oak);
 }
}
