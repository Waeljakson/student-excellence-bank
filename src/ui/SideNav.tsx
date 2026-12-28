import {useEffect,useMemo,useState} from "react";
import {Icon} from "./Graphics";

type Item=[string,string,string];
type Props={profile:any;schoolName:string;items:Item[];tab:string;setTab:(t:any)=>void;badges:Record<string,number>;logo:string;onSignOut:()=>void};
const GROUPS:Array<[string,string[]]>=[
  ["العمل اليومي",["dashboard","checks","khameesna","followup","referrals","medical-excuses","behavioral","student-exits","redemption"]],
  ["الطلاب",["students","rankings","rewards","student-dossier","excellence-path","phase3-support"]],
  ["التقييم والنتائج",["student-evaluations","periodic-evaluations","assessments-admin","period-notices-admin"]],
  ["التقارير والتواصل",["smart-dashboard","teacher-stats","teacher-student-report","student-exit-analytics","phase2-messages","guardian-notifications-report"]],
  ["الحساب والإدارة",["account","admin","system","operational-health"]],
];
const QUICK=["dashboard","checks","followup","khameesna","students"];

export default function SideNav({profile,schoolName,items,tab,setTab,badges,logo,onSignOut}:Props){
  const[open,setOpen]=useState(false);const[q,setQ]=useState("");
  const[closed,setClosed]=useState<Record<string,boolean>>({});
  const groups=useMemo(()=>{
    const known=new Set(GROUPS.flatMap(g=>g[1]));
    return GROUPS.map(([name,ids],i)=>({name,items:[...ids.map(id=>items.find(x=>x[0]===id)).filter(Boolean) as Item[],...(i===GROUPS.length-1?items.filter(x=>!known.has(x[0])):[])]})).filter(g=>g.items.length);
  },[items.map(x=>x[0]).join()]);
  const quick=QUICK.map(id=>items.find(x=>x[0]===id)).filter(Boolean).slice(0,4) as Item[];
  const pick=(id:string)=>{setTab(id);setOpen(false);setQ("");window.scrollTo({top:0})};
  useEffect(()=>{
    const go=(e:Event)=>{const id=(e as CustomEvent).detail;if(items.some(x=>x[0]===id))pick(id)};
    window.addEventListener("sx-go",go);return()=>window.removeEventListener("sx-go",go);
  });
  useEffect(()=>{
    if(!open)return;
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape")setOpen(false)};
    document.body.classList.add("sx-locked");window.addEventListener("keydown",esc);
    return()=>{document.body.classList.remove("sx-locked");window.removeEventListener("keydown",esc)};
  },[open]);
  const button=([id,label]:Item)=><button key={id} type="button" className={tab===id?"active":""} aria-current={tab===id?"page":undefined} onClick={()=>pick(id)}><Icon name={id}/><span>{label}</span>{badges[id]>0&&<i>{badges[id]>99?"99+":badges[id]}</i>}</button>;
  const found=q.trim()?items.filter(x=>x[1].includes(q.trim())):null;
  return <>
    {open&&<div className="sx-scrim no-print" onClick={()=>setOpen(false)}/>}
    <aside className={"sx-side no-print"+(open?" open":"")} aria-label="أقسام المنصة">
      <div className="sx-brand"><img src={logo} alt=""/><div><b>بنك التميز</b><span>{schoolName}</span></div><button type="button" className="sx-close" aria-label="إغلاق القائمة" onClick={()=>setOpen(false)}><Icon name="close"/></button></div>
      {items.length>10&&<label className="sx-search"><Icon name="search"/><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="ابحث عن قسم" aria-label="ابحث عن قسم"/></label>}
      <nav>{found?(found.length?<div className="sx-items">{found.map(button)}</div>:<p>لا يوجد قسم بهذا الاسم.</p>):groups.map((g,i)=>{
        const has=g.items.some(x=>x[0]===tab),shut=closed[g.name]??(i>1&&!has);
        return <div className={"sx-group"+(shut?" shut":"")} key={g.name}><button type="button" className="sx-group-head" aria-expanded={!shut} onClick={()=>setClosed(c=>({...c,[g.name]:!shut}))}>{g.name}<Icon name="chevron"/></button><div className="sx-items">{g.items.map(button)}</div></div>;
      })}</nav>
      <div className="sx-user"><span className="sx-face">{profile.avatar?<img src={profile.avatar} alt=""/>:profile.name?.trim()?.charAt(0)||"م"}</span><div><b>{profile.name}</b>{profile.can_issue&&<small>{profile.is_unlimited?"نقاط غير محدودة":`المتاح هذا الشهر ${profile.remaining??"—"} نقطة`}</small>}</div><button type="button" onClick={onSignOut} aria-label="تسجيل الخروج" title="تسجيل الخروج"><Icon name="signout"/></button></div>
    </aside>
    <div className="sx-dock no-print" role="navigation" aria-label="الأقسام السريعة">{quick.map(([id,label])=><button key={id} type="button" className={tab===id&&!open?"active":""} onClick={()=>pick(id)}><Icon name={id}/><span>{label.replace(" التميز","").replace("دفتر ","").replace("الطلاب والمحافظ","الطلاب")}</span></button>)}<button type="button" className={open||!quick.some(x=>x[0]===tab)?"active":""} aria-expanded={open} aria-label="كل الأقسام" onClick={()=>setOpen(v=>!v)}><Icon name="menu"/><span>المزيد</span></button></div>
  </>;
}
