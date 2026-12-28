import {useEffect,useRef,useState,type CSSProperties} from "react";

const calm=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Duotone icons: [filled layer, stroked layer] on a 24px grid ---------- */
const P:Record<string,[string,string]>={
  dashboard:["M5 10v9h14v-9l-7-6z","M3 11l9-7.5 9 7.5M5 9.5V20h14V9.5M10 20v-6h4v6"],
  checks:["M3 6h18v12H3z","M3 6h18v12H3zM12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6M6 9v6M18 9v6"],
  khameesna:["M7 4h10v6a5 5 0 01-10 0z","M7 4h10v6a5 5 0 01-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 15v3M8 20h8M10 18h4"],
  students:["M9 5a3 3 0 100 6 3 3 0 000-6M3 20a6 6 0 0112 0z","M9 5a3 3 0 100 6 3 3 0 000-6M3 20a6 6 0 0112 0zM15.5 5.4a3 3 0 010 5.2M17 14.5a6 6 0 014 5.5"],
  rankings:["M9 7h6v13H9z","M9 20V7h6v13M3 20v-8h6M15 11h6v9M2.5 20h19M12 2.5v2"],
  rewards:["M4 11h16v9H4z","M3.5 7.5h17V11h-17zM5 11v9h14v-9M12 7.5V20M12 7.5C9 7.5 7 6 8 4.3S12 4 12 7.500 15 2.600 16 4.300 15 7.500 12 7.500"],
  referrals:["M12 3l9 6-9 6z","M20 9H9a5 5 0 000 10h3M15.500 4.500L20 9l-4.500 4.500"],
  redemption:["M9 9m-5 0a5 5 0 1010 0 5 5 0 10-10 0","M9 4a5 5 0 100 10A5 5 0 009 4M15 10.500A5 5 0 1113 19M18 4h3v3M21 4l-4 4M6 20H3v-3"],
  behavioral:["M12 20S4 15 4 9.500A4 4 0 0112 8a4 4 0 018 1.500C20 15 12 20 12 20z","M12 20S4 15 4 9.500A4 4 0 0112 8a4 4 0 018 1.500C20 15 12 20 12 20zM9 11.500l2 2 4-4"],
  "student-evaluations":["M5 5h14v16H5z","M9 5H5v16h14V5h-4M9 3h6v4H9zM8.500 12h7M8.500 16h4"],
  followup:["M6 3h13v18H6z","M6 3h13v18H6zM4 7h4M4 12h4M4 17h4M11.500 8h4M11.500 12h4"],
  "guardian-notifications-report":["M3 6h18v12H3z","M3 6h18v12H3zM3 7l9 6.500L21 7"],
  "student-exits":["M5 3h9v18H5z","M14 21V3H5v18h9zM11 12v.1M14 12h7M18 9l3 3-3 3"],
  "student-exit-analytics":["M4 20V14l5-5 4 3 7-7v15z","M4 4v16h16M7 15l4-4 3 2.500L20 7"],
  "periodic-evaluations":["M4 9h16v11H4z","M4 5h16v15H4zM4 9.500h16M8 3v4M16 3v4M9 14.500l2 2 4-4"],
  "teacher-stats":["M12 9m-6 0a6 6 0 1012 0 6 6 0 10-12 0","M12 3a6 6 0 100 12 6 6 0 000-12M8.500 14L7 21l5-2.500L17 21l-1.500-7M12 6.500v5M9.500 9h5"],
  "teacher-student-report":["M5 3h10l4 4v14H5z","M14.500 3H5v18h14V7.500zM14.500 3v4.500H19M9 17v-3M12 17v-6M15 17v-4"],
  "excellence-path":["M2 20L9 9l4 6 2-3 7 8z","M2 20L9 9l4 6 2-3 7 8zM9 9V3l5 2-5 2"],
  "period-notices":["M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z","M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"],
  "smart-dashboard":["M3 17a9 9 0 0118 0z","M3 17a9 9 0 0118 0zM12 17l4-6M7 13.500v.1M12 10v.1"],
  "student-dossier":["M3 7h18v13H3z","M3 20V5h6l2 2.500h10V20zM12 11a1.800 1.800 0 100 3.600 1.800 1.800 0 000-3.600M8.500 18c.5-2 6.500-2 7 0"],
  "operational-health":["M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z","M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5"],
  announcements:["M4 9h5l9-5v15l-9-5H4z","M4 9h5l9-5v15l-9-5H4zM7 14l1.500 6H11l-1.500-6M21 9.500v4"],
  "phase3-support":["M12 12m-4 0a4 4 0 108 0 4 4 0 10-8 0","M12 3a9 9 0 100 18 9 9 0 000-18M12 8a4 4 0 100 8 4 4 0 000-8M5.700 5.700l3.500 3.500M14.800 14.800l3.500 3.500M18.300 5.700l-3.500 3.500M9.200 14.800l-3.500 3.500"],
  assessments:["M4 4h16v16H4z","M4 4h16v16H4zM7.500 9l1.200 1.200L11 8M7.500 15l1.200 1.200L11 14M14 9.500h3M14 15.500h3"],
  account:["M12 8m-4 0a4 4 0 108 0 4 4 0 10-8 0M4 21a8 8 0 0116 0z","M12 4a4 4 0 100 8 4 4 0 000-8M4 21a8 8 0 0116 0z"],
  admin:["M9 5a3 3 0 100 6 3 3 0 000-6M3 20a6 6 0 0110-4.500V20z","M9 5a3 3 0 100 6 3 3 0 000-6M3 20a6 6 0 019-5.200M17.500 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5M17.500 12.500v2M17.500 19.500v2M13 17h2M20 17h2"],
  system:["M9 7m-2.500 0a2.500 2.500 0 105 0 2.500 2.500 0 10-5 0M15 17m-2.500 0a2.500 2.500 0 105 0 2.500 2.500 0 10-5 0","M3 7h3.500M11.500 7H21M9 4.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5M3 17h9.500M17.500 17H21M15 14.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5"],
  "medical-excuses":["M5 3h9l5 5v13H5z","M12 10v7M8.500 13.500h7"],
  "final-exams":["M4 4h11v16H4z","M15 11V4H4v16h7M7.500 8h4M7.500 12h2.500M13 20l.7-3 6-6 2.300 2.300-6 6z"],
  medals:["M12 15m-5 0a5 5 0 1010 0 5 5 0 10-10 0","M12 10a5 5 0 100 10 5 5 0 000-10M8.500 11L5 3h5l2 5 2-5h5l-3.500 8M12 13v4"],
  updates:["M6 10a6 6 0 0112 0v5l2 3H4l2-3z","M6 10a6 6 0 0112 0v5l2 3H4l2-3zM10 21h4M12 2v2"],
  coin:["M12 12m-9 0a9 9 0 1018 0 9 9 0 10-18 0","M12 3a9 9 0 100 18 9 9 0 000-18M12 7l1.500 3.200 3.500.4-2.600 2.400.7 3.500L12 14.800 8.900 16.500l.7-3.500L7 10.600l3.500-.4z"],
  menu:["M4 4h6v6H4zM14 14h6v6h-6z","M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"],
  search:["","M10.500 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13M15.500 15.500L20 20"],
  signout:["","M10 4H5v16h5M14 8l-4 4 4 4M10 12h10"],
  chevron:["","M6 9l6 6 6-6"],
  close:["","M6 6l12 12M18 6L6 18"],
};
const ALIAS:Record<string,string>={home:"dashboard",overview:"dashboard",competitions:"khameesna",periodic:"periodic-evaluations",individual:"student-evaluations","period-notices-admin":"period-notices","assessments-admin":"assessments","phase2-messages":"announcements","👥":"students","⚡":"coin","▣":"checks","★":"rankings","◆":"coin"};
export function Icon({name}:{name:string}){
  const p=P[name]||P[ALIAS[name]]||P.assessments;
  return <svg className="sx-icon" viewBox="0 0 24 24" aria-hidden="true"><path className="sx-icon-fill" d={p[0]}/><path className="sx-icon-line" d={p[1]}/></svg>;
}

/* ---------- Living guilloche: the engraved rosette printed on banknotes ---------- */
export function Guilloche({tone="light",x=.5,y=.5,size=1}:{tone?:"light"|"gold";x?:number;y?:number;size?:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const cv=ref.current!,ctx=cv.getContext("2d");if(!ctx)return;
    let raf=0,last=0,seen=true,w=0,h=0;
    const still=calm(),step=matchMedia("(max-width:760px)").matches?60:40;
    const colors=tone==="gold"?["#f3c04b","#fff0c2"]:["#8fe3c4","#f3c04b"];
    const resize=()=>{const d=Math.min(devicePixelRatio||1,1.5);w=cv.clientWidth;h=cv.clientHeight;cv.width=w*d;cv.height=h*d;ctx.setTransform(d,0,0,d,0,0)};
    const draw=(t:number)=>{
      ctx.clearRect(0,0,w,h);
      const R=Math.min(Math.max(w,h),900)*.52*size,cx=w*x,cy=h*y;
      ctx.lineWidth=.8;
      // Two counter-turning families of petals weave the moire that engravers use against forgery.
      for(let k=0;k<26;k++){
        const f=(k%13)/12,dir=k<13?1:-1,r=R*(.3+.7*f);
        ctx.strokeStyle=colors[k%13===4||k%13===12?1:0];ctx.globalAlpha=.14+.24*f;
        ctx.beginPath();
        for(let i=0;i<=360;i++){
          const a=i/360*Math.PI*2;
          const q=r*(1+.11*Math.sin(12*a+dir*(f*2.6+t))+.03*Math.sin(36*a-dir*t));
          const px=cx+Math.cos(a+t*.06)*q,py=cy+Math.sin(a+t*.06)*q;
          i?ctx.lineTo(px,py):ctx.moveTo(px,py);
        }
        ctx.stroke();
      }
    };
    const loop=(now:number)=>{raf=0;if(now-last>=step){last=now;draw(now/2600)}if(seen&&!document.hidden)raf=requestAnimationFrame(loop)};
    const wake=()=>{if(!still&&seen&&!document.hidden&&!raf)raf=requestAnimationFrame(loop)};
    const ro=new ResizeObserver(()=>{resize();draw(last/2600)});ro.observe(cv);
    const io=new IntersectionObserver(e=>{seen=e[0].isIntersecting;wake()});io.observe(cv);
    document.addEventListener("visibilitychange",wake);
    return()=>{cancelAnimationFrame(raf);raf=-1;ro.disconnect();io.disconnect();document.removeEventListener("visibilitychange",wake)};
  },[tone,x,y,size]);
  return <canvas ref={ref} className="sx-guilloche" aria-hidden="true"/>;
}

export function Coin({size=64}:{size?:number}){
  const[turn,setTurn]=useState(1);
  return <span className="sx-coin" style={{"--s":size+"px","--turn":turn*360+"deg"} as CSSProperties} onPointerEnter={()=>setTurn(t=>t+1)} aria-hidden="true"><i><Icon name="coin"/></i></span>;
}

/** Counts up once when the figure first appears or changes. */
export function CountUp({value}:{value:number}){
  const target=Number.isFinite(value)?value:0;
  const[shown,setShown]=useState(target);const from=useRef(0);
  useEffect(()=>{
    if(calm()||document.hidden||!Number.isInteger(target)){setShown(target);from.current=target;return}
    const a=from.current,t0=performance.now();let raf=0;
    const run=(now:number)=>{const p=Math.min(1,(now-t0)/800);setShown(Math.round(a+(target-a)*(1-Math.pow(1-p,3))));if(p<1)raf=requestAnimationFrame(run);else from.current=target};
    raf=requestAnimationFrame(run);
    const done=setTimeout(()=>setShown(target),1000);
    return()=>{cancelAnimationFrame(raf);clearTimeout(done)};
  },[target]);
  return <>{shown.toLocaleString("ar-SA")}</>;
}

/** Coins spill when a cheque is issued. */
export function coinBurst(){
  if(calm())return;
  const box=document.createElement("div");box.className="sx-burst";box.setAttribute("aria-hidden","true");
  for(let i=0;i<26;i++){
    const c=document.createElement("i"),a=Math.random()*Math.PI*2,d=120+Math.random()*320;
    c.style.cssText=`--x:${Math.cos(a)*d}px;--y:${Math.sin(a)*d-160}px;--r:${Math.random()*900-450}deg;animation-delay:${Math.random()*.12}s`;
    box.appendChild(c);
  }
  document.body.appendChild(box);setTimeout(()=>box.remove(),1900);
}

type Cheque={name:string;points:number;reason:string;serial?:string};
export function ChequeArt({name,points,reason,serial}:Cheque){
  const ref=useRef<HTMLDivElement>(null);
  return <div className="sx-cheque-wrap" onPointerMove={e=>{if(e.pointerType!=="mouse"||calm())return;const b=ref.current!,r=b.getBoundingClientRect();b.style.setProperty("--ry",((e.clientX-r.left)/r.width-.5)*14+"deg");b.style.setProperty("--rx",(.5-(e.clientY-r.top)/r.height)*12+"deg")}} onPointerLeave={()=>{ref.current?.style.removeProperty("--rx");ref.current?.style.removeProperty("--ry")}}>
    <div className="sx-cheque" ref={ref}>
      <Guilloche tone="gold" x={.16} y={.62} size={.62}/>
      <div className="sx-cheque-top"><b>شيك تميز</b>{serial&&<span dir="ltr">{serial}</span>}</div>
      <div className="sx-cheque-line"><small>يُصرف للطالب</small><strong>{name}</strong></div>
      <div className="sx-cheque-line"><small>نظير</small><span>{reason}</span></div>
      <div className="sx-cheque-sum"><Coin size={46}/><b>{points.toLocaleString("ar-SA")}</b><span>نقطة</span></div>
    </div>
  </div>;
}

const go=(tab:string)=>window.dispatchEvent(new CustomEvent("sx-go",{detail:tab}));
export function DashboardHero({today,pointValue,last,teacher}:{today:number;pointValue:number;last?:{student_name:string;points:number;reason?:string;reason_ar?:string;serial_no:string};teacher:boolean}){
  return <section className="sx-hero">
    <Guilloche x={.78} y={.35} size={1.1}/>
    <div className="sx-hero-copy">
      <h2><CountUp value={today}/> <span>نقطة تميز أضيفت اليوم</span></h2>
      <p>قيمة النقطة {pointValue.toLocaleString("ar-SA")} ر.س</p>
      <div className="sx-hero-actions">
        <button type="button" className="sx-go-main" onClick={()=>go("checks")}><Icon name="checks"/>إصدار شيك تميز</button>
        <button type="button" onClick={()=>go("followup")}><Icon name="followup"/>دفتر المتابعة</button>
        <button type="button" onClick={()=>go(teacher?"khameesna":"students")}><Icon name={teacher?"khameesna":"students"}/>{teacher?"خميسنا غير":"الطلاب والمحافظ"}</button>
      </div>
    </div>
    {last&&<ChequeArt name={last.student_name} points={last.points} reason={last.reason_ar||last.reason||"تميز"} serial={last.serial_no}/>}
  </section>;
}

export function Podium({rows}:{rows:Array<{id:string;name:string;grade_name:string;class_name:string;points:number}>}){
  const top=rows.slice(0,3);if(!top.length)return null;
  return <ol className="sx-podium">{top.map((s,i)=><li key={s.id} className={"p"+(i+1)}>
    <span className="sx-podium-face">{s.name.trim().charAt(0)}</span><b>{s.name}</b><small>{s.grade_name} — فصل {s.class_name}</small>
    <div><strong>{i+1}</strong><span>{Number(s.points).toLocaleString("ar-SA")} نقطة</span></div>
  </li>)}</ol>;
}

/** Phones: a tapped section scrolls into view, and a button leads back to the section grid. */
export function TabJump(){
  const ref=useRef<HTMLButtonElement>(null);const[away,setAway]=useState(false);
  useEffect(()=>{
    const nav=ref.current?.previousElementSibling;if(!nav)return;
    const jump=(e:Event)=>{if(innerWidth>760||!(e.target as Element).closest("button"))return;setTimeout(()=>ref.current?.nextElementSibling?.scrollIntoView({behavior:calm()?"auto":"smooth",block:"start"}),60)};
    const io=new IntersectionObserver(([x])=>setAway(!x.isIntersecting&&x.boundingClientRect.top<0));
    nav.addEventListener("click",jump);io.observe(nav);
    return()=>{nav.removeEventListener("click",jump);io.disconnect()};
  },[]);
  return <button ref={ref} type="button" className={"sx-tabjump no-print"+(away?" on":"")} tabIndex={away?0:-1} onClick={()=>ref.current?.previousElementSibling?.scrollIntoView({behavior:calm()?"auto":"smooth",block:"start"})}><Icon name="menu"/>الأقسام</button>;
}
