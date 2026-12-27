import { useEffect, useMemo, useState } from "react";
import { niceError, rpc } from "./client";

type Row={
  id:string;student_name:string;student_no:string;grade_name?:string|null;class_name?:string|null;
  guardian_name?:string|null;guardian_mobile?:string|null;note_kind:string;category_ar?:string|null;subject_ar?:string|null;
  note_text:string;note_date:string;status:"PENDING"|"PROCESSING"|"SENT"|"FAILED"|"SKIPPED";attempts:number;
  created_at:string;last_attempt_at?:string|null;sent_at?:string|null;meta_message_id?:string|null;last_error?:string|null;
  template_name:string;message_text:string;
};
type Report={generated_at:string;summary:{total:number;sent:number;pending:number;failed:number};rows:Row[]};

const statusLabel=(s:Row["status"])=>s==="SENT"?"أُرسلت بنجاح":s==="PROCESSING"?"جارٍ الإرسال":s==="PENDING"?"معلق":s==="FAILED"?"فشل":"تم التجاوز";
const fmt=(v?:string|null)=>v?new Date(v).toLocaleString("ar-SA",{timeZone:"Asia/Riyadh",dateStyle:"medium",timeStyle:"short"}):"—";

export default function GuardianNotificationReport(){
  const[data,setData]=useState<Report|null>(null);
  const[busy,setBusy]=useState(false);
  const[error,setError]=useState("");
  const[filter,setFilter]=useState<"ALL"|"SENT"|"PENDING"|"FAILED">("ALL");
  const[query,setQuery]=useState("");

  async function load(){
    setBusy(true);setError("");
    try{setData(await rpc<Report>("api_guardian_whatsapp_report"))}
    catch(e){setError(niceError(e))}
    finally{setBusy(false)}
  }
  useEffect(()=>{void load()},[]);

  const rows=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return (data?.rows||[]).filter(r=>{
      const statusOk=filter==="ALL"||(filter==="SENT"&&r.status==="SENT")||(filter==="PENDING"&&["PENDING","PROCESSING"].includes(r.status))||(filter==="FAILED"&&["FAILED","SKIPPED"].includes(r.status));
      if(!statusOk)return false;
      if(!q)return true;
      return [r.student_name,r.student_no,r.guardian_name,r.guardian_mobile,r.note_text,r.category_ar].some(v=>String(v||"").toLowerCase().includes(q));
    })
  },[data,filter,query]);

  return <><header className="topbar"><div><span>متابعة الإرسال</span><h1>تقرير إشعارات ولي الأمر</h1><p>سجل تدقيقي لرسائل واتساب المرتبطة بملاحظات الطلاب.</p></div><button className="btn primary" onClick={()=>void load()} disabled={busy}>{busy?"جارٍ التحديث...":"تحديث التقرير"}</button></header>
  <main className="content">
    {error&&<div className="notice error">{error}</div>}
    <section className="stats-grid">
      <article className="stat-card"><small>إجمالي الإشعارات</small><strong>{Number(data?.summary.total||0).toLocaleString("ar-SA")}</strong></article>
      <article className="stat-card"><small>تم الإرسال بنجاح</small><strong>{Number(data?.summary.sent||0).toLocaleString("ar-SA")}</strong></article>
      <article className="stat-card"><small>معلق / جارٍ الإرسال</small><strong>{Number(data?.summary.pending||0).toLocaleString("ar-SA")}</strong></article>
      <article className="stat-card"><small>فشل / تم التجاوز</small><strong>{Number(data?.summary.failed||0).toLocaleString("ar-SA")}</strong></article>
    </section>

    <section className="panel">
      <div className="panel-title"><div><h3>سجل رسائل واتساب</h3><p>متابعة حالة إشعارات أولياء الأمور المرسلة عبر واتساب.</p></div></div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:14}}>
        <input className="input" style={{minWidth:260,flex:"1 1 300px"}} value={query} onChange={e=>setQuery(e.target.value)} placeholder="بحث بالطالب أو ولي الأمر أو رقم الجوال أو الملاحظة"/>
        <select className="input" value={filter} onChange={e=>setFilter(e.target.value as any)} style={{minWidth:180}}>
          <option value="ALL">كل الحالات</option><option value="SENT">تم الإرسال</option><option value="PENDING">معلق / جارٍ</option><option value="FAILED">فشل / تجاوز</option>
        </select>
      </div>
      <div className="gn-wrap">
        <table className="gn-table">
          <thead><tr><th>الحالة</th><th>الطالب</th><th>ولي الأمر</th><th>وقت الإرسال</th><th>الملاحظة الأصلية</th><th>رسالة واتساب</th></tr></thead>
          <tbody>
            {rows.map(r=><tr key={r.id}>
              <td data-label="الحالة"><b className={"gn-status "+r.status.toLowerCase()}>{statusLabel(r.status)}</b><small style={{display:"block"}}>محاولات: {r.attempts}</small>{r.last_error&&<small style={{display:"block"}}>{r.last_error}</small>}</td>
              <td data-label="الطالب"><b>{r.student_name}</b><small style={{display:"block"}}>{r.student_no}</small><small style={{display:"block"}}>{r.grade_name||"—"} / {r.class_name||"—"}</small></td>
              <td data-label="ولي الأمر"><b>{r.guardian_name||"ولي أمر الطالب"}</b><small style={{display:"block"}}><bdi dir="ltr">{r.guardian_mobile||"—"}</bdi></small></td>
              <td data-label="وقت الإرسال">{r.status==="SENT"?fmt(r.sent_at):fmt(r.last_attempt_at||r.created_at)}</td>
              <td data-label="الملاحظة"><b>{r.category_ar||r.subject_ar||"ملاحظة"}</b>{r.note_text.length>140?<details className="gn-more"><summary><span>{r.note_text}</span></summary></details>:<div className="gn-text">{r.note_text}</div>}<small>{r.note_date}</small></td>
              <td data-label="رسالة واتساب"><details className="gn-msg"><summary>عرض الرسالة</summary><div className="gn-text">{r.message_text}</div><small>القالب: {r.template_name}</small></details></td>
              
            </tr>)}
            {!busy&&!rows.length&&<tr><td colSpan={6} style={{textAlign:"center",padding:24}}>لا توجد إشعارات مطابقة.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  </main></>;
}
