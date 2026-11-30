import {useEffect,useMemo,useState} from "react";
import {niceError,rpc} from "./client";
import "./assessment-nonresponders-report.css";

type PendingStudent={
  student_id:string;
  student_no:string;
  student_name:string;
  grade_name:string;
  class_name:string;
};
type ClassSummary={
  grade_name:string;
  class_name:string;
  eligible:number;
  submitted:number;
  remaining:number;
  completion_pct:number;
};
type PendingData={
  scale_id:string;
  generated_at:string;
  eligible_count:number;
  submitted_count:number;
  remaining_count:number;
  completion_pct:number;
  class_summary:ClassSummary[];
  students:PendingStudent[];
};

const keyOf=(grade:string,cls:string)=>`${grade}|||${cls}`;
const pct=(v:number)=>`${Number(v||0).toFixed(1).replace(".0","")}%`;

export default function AssessmentNonrespondersReport({
  scaleId,schoolName
}:{scaleId:string;schoolName:string}){
  const[data,setData]=useState<PendingData|null>(null);
  const[loading,setLoading]=useState(false);
  const[error,setError]=useState("");
  const[selected,setSelected]=useState("ALL");
  const[printScope,setPrintScope]=useState<"ALL"|"SELECTED">("ALL");

  async function load(){
    if(!scaleId)return;
    setLoading(true);setError("");
    try{
      const d=await rpc<PendingData>("api_assessment_nonresponders",{p_scale_id:scaleId});
      setData(d);
    }catch(e){setError(niceError(e))}
    finally{setLoading(false)}
  }
  useEffect(()=>{void load()},[scaleId]);
  useEffect(()=>{
    const clear=()=>setPrintScope("ALL");
    window.addEventListener("afterprint",clear);
    return()=>window.removeEventListener("afterprint",clear);
  },[]);

  const classes=useMemo(()=>data?.class_summary||[],[data]);
  const selectedClass=useMemo(()=>classes.find(x=>keyOf(x.grade_name,x.class_name)===selected)||null,[classes,selected]);

  const visibleClasses=useMemo(()=>{
    if(!data)return [];
    if(printScope==="SELECTED"&&selectedClass)return [selectedClass];
    return classes.filter(x=>x.remaining>0);
  },[data,classes,printScope,selectedClass]);

  const grouped=useMemo(()=>{
    if(!data)return [];
    return visibleClasses.map(c=>({
      summary:c,
      students:data.students.filter(s=>s.grade_name===c.grade_name&&s.class_name===c.class_name)
    }));
  },[data,visibleClasses]);

  function doPrint(scope:"ALL"|"SELECTED"){
    if(scope==="SELECTED"&&!selectedClass)return;
    setPrintScope(scope);
    window.setTimeout(()=>window.print(),80);
  }

  if(error)return <section className="nonresponders-report panel" dir="rtl">
    <div className="notice error">{error}</div>
    <button className="btn secondary" onClick={()=>void load()}>إعادة المحاولة</button>
  </section>;

  return <section className="nonresponders-report" dir="rtl">
    <div className="nonresponders-toolbar no-print">
      <div>
        <span className="eyebrow">متابعة تطبيق المقياس</span>
        <h2>الطلاب الذين لم يؤدوا مقياس الألعاب الإلكترونية</h2>
        <p>قائمة لحظية تتحدث تلقائيًا كلما أرسل طالب المقياس.</p>
      </div>
      <div className="nonresponders-actions">
        <button className="btn secondary" disabled={loading} onClick={()=>void load()}>
          {loading?"جارٍ التحديث...":"↻ تحديث"}
        </button>
        <button className="btn primary" disabled={!data?.remaining_count} onClick={()=>doPrint("ALL")}>
          🖨 طباعة المدرسة كاملة
        </button>
      </div>
    </div>

    {loading&&!data&&<div className="panel">جارٍ تحميل الطلاب الذين لم يؤدوا المقياس...</div>}

    {data&&<>
      <div className="pending-kpis no-print">
        <article><span>إجمالي المستهدفين</span><b>{data.eligible_count}</b><small>طالبًا</small></article>
        <article><span>أتموا المقياس</span><b>{data.submitted_count}</b><small>{pct(data.completion_pct)} من المستهدفين</small></article>
        <article className="pending-important"><span>لم يؤدوا المقياس</span><b>{data.remaining_count}</b><small>يحتاجون متابعة</small></article>
        <article><span>الفصول غير المكتملة</span><b>{classes.filter(x=>x.remaining>0).length}</b><small>فصلًا</small></article>
      </div>

      <section className="panel pending-filter no-print">
        <label>
          <span>اختيار فصل</span>
          <select value={selected} onChange={e=>setSelected(e.target.value)}>
            <option value="ALL">كل الفصول</option>
            {classes.map(c=><option key={keyOf(c.grade_name,c.class_name)} value={keyOf(c.grade_name,c.class_name)}>
              {c.grade_name} — فصل {c.class_name} — متبقي {c.remaining}
            </option>)}
          </select>
        </label>
        <button className="btn primary" disabled={selected==="ALL"||!selectedClass} onClick={()=>doPrint("SELECTED")}>
          🖨 طباعة الفصل المحدد
        </button>
      </section>

      <section className="panel class-pending-summary no-print">
        <header>
          <div><span className="eyebrow">ملخص الفصول</span><h3>نسبة الإنجاز والمتبقي في كل فصل</h3></div>
        </header>
        <div className="table-wrap">
          <table>
            <thead><tr><th>الصف / الفصل</th><th>المستهدفون</th><th>أتموا</th><th>لم يؤدوا</th><th>الإنجاز</th></tr></thead>
            <tbody>{classes.map(c=><tr key={keyOf(c.grade_name,c.class_name)} className={c.remaining===0?"complete-row":""}>
              <td><b>{c.grade_name}</b><small>فصل {c.class_name}</small></td>
              <td>{c.eligible}</td><td>{c.submitted}</td>
              <td><strong>{c.remaining}</strong></td>
              <td><span className="completion-pill">{pct(c.completion_pct)}</span></td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>

      <div className="pending-print-area">
        <header className="pending-print-header">
          <div className="print-school">
            <span>متوسطة وثانوية مشكاة الشعلة الأهلية</span>
            <h1>تقرير الطلاب الذين لم يؤدوا مقياس الألعاب الإلكترونية</h1>
            <p>{schoolName}</p>
          </div>
          <div className="print-meta">
            <span>تاريخ التقرير</span>
            <b>{new Date().toLocaleDateString("ar-SA",{dateStyle:"long"})}</b>
            <span>وقت الاستخراج</span>
            <b>{new Date().toLocaleTimeString("ar-SA",{hour:"2-digit",minute:"2-digit"})}</b>
          </div>
        </header>

        <div className="print-summary">
          <div><span>المستهدفون</span><b>{data.eligible_count}</b></div>
          <div><span>أتموا المقياس</span><b>{data.submitted_count}</b></div>
          <div><span>المتبقي</span><b>{printScope==="SELECTED"&&selectedClass?selectedClass.remaining:data.remaining_count}</b></div>
          <div><span>نسبة الإنجاز</span><b>{printScope==="SELECTED"&&selectedClass?pct(selectedClass.completion_pct):pct(data.completion_pct)}</b></div>
        </div>

        {grouped.length===0?<div className="all-complete">لا يوجد طلاب متبقون ضمن النطاق المحدد.</div>:
          grouped.map((g,index)=><section className="pending-class-block" key={keyOf(g.summary.grade_name,g.summary.class_name)}>
            <div className="pending-class-title">
              <div><span>الصف</span><h2>{g.summary.grade_name} — فصل {g.summary.class_name}</h2></div>
              <div className="class-stats">
                <span>المستهدف <b>{g.summary.eligible}</b></span>
                <span>أتموا <b>{g.summary.submitted}</b></span>
                <span>المتبقي <b>{g.summary.remaining}</b></span>
                <span>الإنجاز <b>{pct(g.summary.completion_pct)}</b></span>
              </div>
            </div>
            <table className="pending-students-table">
              <thead><tr><th>#</th><th>اسم الطالب</th><th>الرقم الطلابي</th><th>الصف</th><th>الفصل</th></tr></thead>
              <tbody>{g.students.map((s,i)=><tr key={s.student_id}>
                <td>{i+1}</td><td><b>{s.student_name}</b></td><td>{s.student_no}</td><td>{s.grade_name}</td><td>{s.class_name}</td>
              </tr>)}</tbody>
            </table>
            {index<grouped.length-1&&<div className="print-class-separator"/>}
          </section>)
        }

        <footer className="pending-print-footer">
          <div><b>قسم التوجيه الطلابي</b><span>تقرير إداري لمتابعة استكمال المقياس</span></div>
          <div><span>عدد الطلاب المتبقين في هذا التقرير</span><b>{grouped.reduce((n,g)=>n+g.students.length,0)}</b></div>
        </footer>
      </div>
    </>}
  </section>;
}