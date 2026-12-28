import {useEffect,useMemo,useState} from "react";
import {niceError,rpc} from "./client";
import "./medical-excuses.css";

type Status="PENDING"|"ACCEPTED"|"REJECTED";
type Excuse={id:string;starts_on:string;days:number;status:Status;note:string|null;created_at:string};
type StaffExcuse=Excuse&{reviewed_at:string|null;reviewer:string|null;can_review:boolean;student_name:string;student_no:string;stage:string;grade_name:string;class_name:string;mime:string;guardian_mobile:string|null};
type Doc={name:string;mime:string;url:string};
export type GuardianAccess={studentId:string;studentNo?:string;schoolCode?:string;token?:string};

const MAX_BYTES=3*1024*1024;
const day=(offset=0)=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh"}).format(new Date(Date.now()+offset*86400000));
const show=(d:string)=>new Intl.DateTimeFormat("ar-u-nu-latn-ca-gregory",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(d+"T12:00:00Z"));
const lastDay=(d:string,days:number)=>new Date(Date.parse(d+"T12:00:00Z")+(days-1)*86400000).toISOString().slice(0,10);
const daysText=(n:number)=>n===1?"يوم واحد":n===2?"يومان":n<=10?`${n} أيام`:`${n} يومًا`;
const period=(e:{starts_on:string;days:number})=>e.days===1?show(e.starts_on):`من ${show(e.starts_on)} إلى ${show(lastDay(e.starts_on,e.days))}`;
const ERRORS:Record<string,string>={
  EXCUSE_FILE_REQUIRED:"أرفق صورة التقرير الطبي أو ملف PDF. لا يُرسل العذر بدون مستند.",
  EXCUSE_FILE_INVALID:"الملف غير مقروء. أرفق صورة واضحة أو ملف PDF.",
  EXCUSE_FILE_TOO_LARGE:"حجم الملف كبير. الحد الأقصى 3 ميجابايت، ويمكنك تصوير التقرير بدلًا من رفعه.",
  EXCUSE_DATE_INVALID:"اختر تاريخًا خلال آخر 30 يومًا أو الأسبوع القادم.",
  EXCUSE_DAYS_INVALID:"عدد الأيام يجب أن يكون من 1 إلى 60.",
  EXCUSE_OVERLAP:"يوجد عذر مرفوع لنفس هذه الأيام. تجده في قائمة الأعذار بالأسفل.",
  EXCUSE_DAILY_LIMIT:"رفعت 3 أعذار خلال 24 ساعة. حاول غدًا أو تواصل مع المدرسة.",
  EXCUSE_REASON_REQUIRED:"اكتب سبب عدم القبول ليظهر لولي الأمر.",
  EXCUSE_ACCESS_DENIED:"هذا العذر لا يتبع المرحلة المسندة إليك.",
  GUARDIAN_REQUIRED:"تعذر التحقق من بيانات الطالب. اخرج وادخل البوابة مرة أخرى.",
};
const explain=(e:unknown)=>{const m=e instanceof Error?e.message:String((e as any)?.message||e);const k=Object.keys(ERRORS).find(x=>m.includes(x));return k?ERRORS[k]:niceError(e)};

function Badge({status}:{status:Status}){
  return <span className={"mx-status "+status.toLowerCase()}>{status==="PENDING"?"بانتظار المراجعة":status==="ACCEPTED"?"مقبول":"غير مقبول"}</span>;
}

/** Phone photos are several megabytes; redraw them small enough to send, still sharp enough to read. */
async function prepare(file:File):Promise<{name:string;blob:Blob}>{
  const pdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name);
  if(pdf){if(file.size>MAX_BYTES)throw new Error("EXCUSE_FILE_TOO_LARGE");return{name:file.name,blob:file}}
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;
    await img.decode().catch(()=>{throw new Error("EXCUSE_FILE_INVALID")});
    const scale=Math.min(1,2000/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const g=canvas.getContext("2d")!;g.fillStyle="#fff";g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(img,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,"image/jpeg",.82));
    if(!blob)throw new Error("EXCUSE_FILE_INVALID");
    if(blob.size>MAX_BYTES)throw new Error("EXCUSE_FILE_TOO_LARGE");
    return{name:file.name.replace(/\.[^.]*$/,"")+".jpg",blob};
  }finally{URL.revokeObjectURL(url)}
}
const base64=(b:Blob)=>new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(",")[1]||"");r.onerror=()=>no(new Error("EXCUSE_FILE_INVALID"));r.readAsDataURL(b)});

export function GuardianMedicalExcuses({studentId,studentNo,schoolCode,token}:GuardianAccess){
  const access={p_student_id:studentId,p_student_no:studentNo||null,p_school_code:schoolCode||null,p_token:token||null};
  const[rows,setRows]=useState<Excuse[]|null>(null);
  const[date,setDate]=useState(day());const[days,setDays]=useState("1");
  const[file,setFile]=useState<{name:string;blob:Blob;preview:string}|null>(null);
  const[busy,setBusy]=useState("");const[error,setError]=useState("");const[done,setDone]=useState("");
  const load=()=>rpc<Excuse[]>("api_medical_excuses_guardian",access).then(r=>setRows(Array.isArray(r)?r:[])).catch(e=>{setRows([]);setError(explain(e))});
  useEffect(()=>{setRows(null);setFile(null);setError("");setDone("");void load()},[studentId]);
  useEffect(()=>()=>{if(file?.preview)URL.revokeObjectURL(file.preview)},[file]);
  const n=Number(days);const daysOk=Number.isInteger(n)&&n>=1&&n<=60;

  async function choose(f?:File){
    if(!f)return;setError("");setDone("");setBusy("file");
    try{const p=await prepare(f);setFile({...p,preview:p.blob.type.startsWith("image/")?URL.createObjectURL(p.blob):""})}
    catch(e){setFile(null);setError(explain(e))}finally{setBusy("")}
  }
  async function submit(e:React.FormEvent){
    e.preventDefault();if(busy)return;setError("");setDone("");
    if(!date)return setError(ERRORS.EXCUSE_DATE_INVALID);
    if(!daysOk)return setError(ERRORS.EXCUSE_DAYS_INVALID);
    if(!file)return setError(ERRORS.EXCUSE_FILE_REQUIRED);
    setBusy("send");
    try{
      await rpc("api_medical_excuse_submit",{...access,p_starts_on:date,p_days:n,p_file_name:file.name,p_file_base64:await base64(file.blob)});
      setDone("وصل العذر إلى وكيل المرحلة والموجه الطلابي. تابع حالته من القائمة بالأسفل.");
      setFile(null);setDays("1");setDate(day());await load();
    }catch(x){setError(explain(x))}finally{setBusy("")}
  }
  return <section className="portal-panel mx-guardian">
    <div className="portal-panel-title"><div><h3>رفع عذر طبي</h3><p>حدد أيام الغياب وأرفق التقرير، ويصل مباشرة إلى وكيل المرحلة والموجه الطلابي.</p></div></div>
    <form className="mx-form" onSubmit={submit} noValidate>
      <label><span>تاريخ بداية العذر</span><input type="date" value={date} min={day(-30)} max={day(7)} onChange={e=>setDate(e.target.value)} required/></label>
      <div className="mx-field"><label htmlFor="mx-days"><span>عدد الأيام</span></label>
        <div className="mx-stepper"><button type="button" aria-label="زيادة يوم" disabled={n>=60} onClick={()=>setDays(String(daysOk?n+1:1))}>+</button>
          <input id="mx-days" type="number" inputMode="numeric" min={1} max={60} value={days} onChange={e=>setDays(e.target.value)}/>
          <button type="button" aria-label="إنقاص يوم" disabled={!(n>1)} onClick={()=>setDays(String(daysOk?n-1:1))}>−</button></div></div>
      {date&&daysOk&&<p className="mx-period">{daysText(n)}: {period({starts_on:date,days:n})}</p>}
      <label className={"mx-drop"+(file?" has":"")}>
        <input type="file" accept="image/*,application/pdf" onChange={e=>{void choose(e.target.files?.[0]);e.target.value=""}}/>
        {file?.preview&&<img src={file.preview} alt="معاينة المستند"/>}
        <span><b>{busy==="file"?"جارٍ تجهيز المستند...":file?file.name:"أرفق التقرير الطبي (إجباري)"}</b><small>{file?"اضغط هنا لتغيير المستند":"صوّر التقرير أو اختر صورة أو ملف PDF"}</small></span>
      </label>
      {error&&<div className="notice error" role="alert">{error}</div>}
      {done&&<div className="notice success" role="status">{done}</div>}
      <button type="submit" className="btn primary" disabled={!!busy}>{busy==="send"?"جارٍ الإرسال...":"إرسال العذر"}</button>
    </form>
    <h4>الأعذار المرفوعة</h4>
    {!rows?<div className="empty">جارٍ تحميل الأعذار...</div>:!rows.length?<div className="empty">لم ترفع أي عذر حتى الآن.</div>:
      <ul className="mx-list">{rows.map(r=><li key={r.id}><div><b>{daysText(r.days)}</b><small>{period(r)}</small>{r.note&&<p>ملاحظة المدرسة: {r.note}</p>}</div><Badge status={r.status}/></li>)}</ul>}
  </section>;
}

const FILTERS:Array<[Status|"ALL",string]>=[["PENDING","بانتظار المراجعة"],["ACCEPTED","المقبولة"],["REJECTED","غير المقبولة"],["ALL","الكل"]];

export default function MedicalExcuses(){
  const[rows,setRows]=useState<StaffExcuse[]|null>(null);const[error,setError]=useState("");
  const[filter,setFilter]=useState<Status|"ALL">("PENDING");const[q,setQ]=useState("");
  const[active,setActive]=useState<StaffExcuse|null>(null);const[doc,setDoc]=useState<Doc|null>(null);
  const[note,setNote]=useState("");const[busy,setBusy]=useState("");const[dialogError,setDialogError]=useState("");
  const load=()=>rpc<StaffExcuse[]>("api_medical_excuses_staff").then(r=>{setRows(Array.isArray(r)?r:[]);setError("")}).catch(e=>{setRows(v=>v||[]);setError(explain(e))});
  useEffect(()=>{void load()},[]);
  useEffect(()=>{
    setDoc(null);setNote("");setDialogError("");if(!active)return;
    let alive=true,url="";
    rpc<{name:string;mime:string;base64:string}>("api_medical_excuse_file",{p_id:active.id}).then(f=>{
      if(!alive)return;const raw=atob(f.base64);const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
      url=URL.createObjectURL(new Blob([bytes],{type:f.mime}));setDoc({name:f.name,mime:f.mime,url});
    }).catch(e=>{if(alive)setDialogError(explain(e))});
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape")setActive(null)};window.addEventListener("keydown",esc);
    return()=>{alive=false;window.removeEventListener("keydown",esc);if(url)URL.revokeObjectURL(url)};
  },[active?.id]);
  const count=(s:Status|"ALL")=>(rows||[]).filter(r=>s==="ALL"||r.status===s).length;
  const stages=useMemo(()=>[...new Set((rows||[]).map(r=>r.stage))],[rows]);
  const[stage,setStage]=useState("");
  const list=(rows||[]).filter(r=>(filter==="ALL"||r.status===filter)&&(!stage||r.stage===stage)&&(!q.trim()||r.student_name.includes(q.trim())||r.student_no.includes(q.trim())));
  async function review(status:"ACCEPTED"|"REJECTED"){
    if(!active||busy)return;setDialogError("");
    if(status==="REJECTED"&&!note.trim())return setDialogError(ERRORS.EXCUSE_REASON_REQUIRED);
    setBusy(status);
    try{await rpc("api_medical_excuse_review",{p_id:active.id,p_status:status,p_note:note.trim()||null});setActive(null);await load();window.dispatchEvent(new Event("medical-excuses-changed"))}
    catch(e){setDialogError(explain(e))}finally{setBusy("")}
  }
  return <section className="panel mx-staff">
    <div className="panel-title"><div><h3>الأعذار الطبية</h3><p>الأعذار التي رفعها أولياء الأمور للطلاب التابعين لك.</p></div></div>
    <div className="mx-filters">{FILTERS.map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} className={filter===id?"active":""} onClick={()=>setFilter(id)}>{label} <b>{count(id)}</b></button>)}</div>
    <div className="mx-search"><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="ابحث باسم الطالب أو هويته" aria-label="بحث"/>
      {stages.length>1&&<select value={stage} onChange={e=>setStage(e.target.value)} aria-label="المرحلة"><option value="">كل المراحل</option>{stages.map(s=><option key={s}>{s}</option>)}</select>}<button type="button" className="btn ghost" onClick={()=>void load()}>تحديث</button></div>
    {error&&<div className="notice error" role="alert">{error}</div>}
    {!rows?<div className="empty">جارٍ تحميل الأعذار...</div>:!list.length?<div className="empty">{filter==="PENDING"&&!q?"لا توجد أعذار بانتظار المراجعة.":"لا توجد أعذار مطابقة."}</div>:
      <ul className="mx-list">{list.map(r=><li key={r.id}><div><b>{r.student_name}</b><small>{r.grade_name}، فصل {r.class_name}</small><p>{daysText(r.days)}: {period(r)}</p></div><Badge status={r.status}/><button type="button" className="btn primary" onClick={()=>setActive(r)}>{r.can_review&&r.status==="PENDING"?"عرض ومراجعة":"عرض المستند"}</button></li>)}</ul>}
    {active&&<div className="mx-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setActive(null)}}><div className="mx-dialog" role="dialog" aria-modal="true" aria-label={"عذر الطالب "+active.student_name}>
      <header><div><h3>{active.student_name}</h3><p>{active.grade_name}، فصل {active.class_name}</p></div><button type="button" className="mx-close" aria-label="إغلاق" autoFocus onClick={()=>setActive(null)}>×</button></header>
      <div className="mx-body">
        <dl><div><dt>مدة العذر</dt><dd>{daysText(active.days)}: {period(active)}</dd></div>
          {active.guardian_mobile&&<div><dt>جوال ولي الأمر</dt><dd><a href={"tel:"+active.guardian_mobile} dir="ltr">{active.guardian_mobile}</a></dd></div>}
          <div><dt>الحالة</dt><dd><Badge status={active.status}/>{active.reviewer&&<small> راجعه {active.reviewer}</small>}</dd></div>
          {active.note&&<div><dt>الملاحظة</dt><dd>{active.note}</dd></div>}</dl>
        <div className="mx-doc">{!doc?!dialogError&&<div className="empty">جارٍ فتح المستند...</div>:doc.mime==="application/pdf"?<iframe src={doc.url} title="المستند الطبي"/>:<img src={doc.url} alt="المستند الطبي"/>}</div>
        {doc&&<a className="btn ghost" href={doc.url} target="_blank" rel="noopener" download={doc.mime==="application/pdf"?doc.name:undefined}>{doc.mime==="application/pdf"?"تنزيل المستند":"فتح المستند بالحجم الكامل"}</a>}
        {active.can_review&&active.status==="PENDING"&&<label className="mx-note"><span>ملاحظة لولي الأمر (إجبارية عند عدم القبول)</span><textarea rows={2} maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/><small>تظهر الملاحظة في بوابة ولي الأمر، فلا تكتب فيها تفاصيل مرضية.</small></label>}
        {dialogError&&<div className="notice error" role="alert">{dialogError}</div>}
      </div>
      {active.can_review&&active.status==="PENDING"&&<footer><button type="button" className="btn primary" disabled={!!busy||!doc} onClick={()=>void review("ACCEPTED")}>{busy==="ACCEPTED"?"جارٍ الحفظ...":"قبول العذر"}</button><button type="button" className="btn mx-reject" disabled={!!busy||!doc} onClick={()=>void review("REJECTED")}>{busy==="REJECTED"?"جارٍ الحفظ...":"عدم القبول"}</button></footer>}
    </div></div>}
  </section>;
}
