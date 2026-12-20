import React,{useLayoutEffect,useRef,useState} from 'react';

// Let the browser lay out whole records into page-sized columns.
export default function DeskPages({children,wide}){
 const ref=useRef(null);
 const [page,setPage]=useState(0),[count,setCount]=useState(1);
 useLayoutEffect(()=>{
  if(wide)return;
  const el=ref.current;
  function measure(){
   if(!el.clientWidth)return;
   const n=Math.max(1,Math.round((el.scrollWidth+24)/(el.clientWidth+24)));
   setCount(n);
   setPage(p=>Math.min(p,n-1));
  }
  let lastPrompt=null;
  const size=new ResizeObserver(measure),content=new MutationObserver(()=>{
   measure();
   const prompt=el.querySelector('.hr-confirm, .personnel [role="status"]:not(:empty)');
   if(prompt&&prompt!==lastPrompt&&el.clientWidth){
    const offset=prompt.getBoundingClientRect().left-el.getBoundingClientRect().left;
    setPage(Math.max(0,Math.floor(offset/(el.clientWidth+24))));
   }
   lastPrompt=prompt;
  });
  size.observe(el);
  content.observe(el,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:['open','class']});
  measure();
  return ()=>{size.disconnect();content.disconnect()};
 },[wide]);
 function move(delta){setPage(p=>Math.max(0,Math.min(count-1,p+delta)))}
 function reveal(e){
  const frame=ref.current.getBoundingClientRect();
  const dx=e.target.getBoundingClientRect().left-frame.left;
  setPage(Math.max(0,Math.min(count-1,Math.floor(dx/(frame.width+24)))));
 }
 if(wide)return <div className="pc-content desktop-scroll"><div className="page-flow">{children}</div></div>;
 return <div className="pc-content" onKeyDown={e=>{
  if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();move(e.key==='PageDown'?1:-1)}
 }}>
  <div className="page-window"><div className="page-flow" ref={ref} onFocus={reveal} style={{transform:'translateX(calc(-'+page+' * (100% + 24px)))'}}>{children}</div></div>
  <footer className="page-controls" hidden={count===1}>
   <button disabled={!page} onClick={()=>move(-1)}>‹　이전</button>
   <span aria-live="polite">{page+1}　/　{count}</span>
   <button disabled={page>=count-1} onClick={()=>move(1)}>다음　›</button>
  </footer>
 </div>
}
