import {useEffect,useState} from "react";
import {niceError,rpc} from "./client";
import "./final-exams.css";

type Exam={date:string;hijri:string;subject:string;central:boolean;from:string;to:string};
type Term={semester:1|2;academic_year:string;instructions:string[];seat:{seat_no:string;committee_no:number;room:string}|null;schedule:Exam[]};
type Data={student:{name:string;grade_name:string;class_name:string};school_name:string;terms:Term[]};
export type FinalExamAccess={studentId?:string;studentNo?:string;schoolCode?:string;token?:string};

const SCHOOL_LOGO=`${import.meta.env.BASE_URL}school-logo.png`;
const SEMESTERS:Array<[1|2,string]>=[[1,"الفصل الدراسي الأول"],[2,"الفصل الدراسي الثاني"]];
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Riyadh"}).format(new Date());
const weekday=(d:string)=>new Intl.DateTimeFormat("ar",{weekday:"long",timeZone:"Asia/Riyadh"}).format(new Date(d+"T12:00:00+03:00"));
const daysTo=(d:string)=>Math.round((Date.parse(d)-Date.parse(today()))/86400000);
const inDays=(n:number)=>n===0?"اليوم":n===1?"غدًا":n===2?"بعد يومين":n<=10?`بعد ${n} أيام`:`بعد ${n} يومًا`;

function useFinalExams({studentId,studentNo,schoolCode,token}:FinalExamAccess){
  const[data,setData]=useState<Data|null>(null);const[error,setError]=useState("");
  useEffect(()=>{
    let alive=true;setData(null);setError("");
    rpc<Data>("api_final_exams",{p_student_id:studentId||null,p_student_no:studentNo||null,p_school_code:schoolCode||null,p_token:token||null})
      .then(d=>{if(alive)setData(d)}).catch(e=>{if(alive)setError(niceError(e))});
    return()=>{alive=false};
  },[studentId,studentNo,schoolCode,token]);
  return{data,error};
}

function SeatCard({data,term}:{data:Data;term:Term}){
  const s=term.seat!;
  return <article className="exam-card">
    <header><img src={SCHOOL_LOGO} alt="شعار المدرسة"/><div><span>{data.school_name}</span><h3>بطاقة الاختبارات النهائية</h3><small>{SEMESTERS[term.semester-1][1]} · {term.academic_year}</small></div></header>
    <div className="exam-card-name"><small>اسم الطالب</small><strong>{data.student.name}</strong><span>{data.student.grade_name} — فصل {data.student.class_name}</span></div>
    <div className="exam-card-seat"><small>رقم الجلوس</small><b dir="ltr">{s.seat_no}</b></div>
    <div className="exam-card-place"><div><small>رقم اللجنة</small><b>{s.committee_no}</b></div><div><small>مقر اللجنة</small><b>{s.room}</b></div></div>
  </article>;
}

/** Compact card on the landing tab; renders nothing until the student has a seat. */
export function FinalExamHomeCard({onOpen,...access}:FinalExamAccess&{onOpen:()=>void}){
  const{data}=useFinalExams(access);
  const term=data?.terms.filter(t=>t.seat&&t.schedule.some(e=>e.date>=today())).pop();
  if(!data||!term?.seat)return null;
  const next=term.schedule.find(e=>e.date>=today())!;
  return <button type="button" className="exam-home" onClick={()=>{onOpen();setTimeout(()=>document.querySelector(".final-exams")?.scrollIntoView({behavior:"smooth",block:"start"}),80)}}>
    <span className="exam-home-title"><b>بطاقة الاختبارات النهائية</b><small>الاختبار القادم: {next.subject}، {weekday(next.date)} {next.from} ({inDays(daysTo(next.date))})</small></span>
    <span className="exam-home-seat"><small>رقم الجلوس</small><b dir="ltr">{term.seat.seat_no}</b></span>
    <span><small>اللجنة</small><b>{term.seat.committee_no}</b></span>
    <span><small>المقر</small><b>{term.seat.room}</b></span>
    <em>عرض البطاقة والجدول</em>
  </button>;
}

export default function FinalExams(access:FinalExamAccess){
  const{data,error}=useFinalExams(access);
  const[semester,setSemester]=useState<1|2>(1);
  useEffect(()=>{if(data?.terms.length)setSemester(data.terms[data.terms.length-1].semester)},[data]);
  const term=data?.terms.find(t=>t.semester===semester);
  const next=term?.schedule.find(e=>e.date>=today());
  return <section className="portal-panel final-exams">
    <div className="portal-panel-title"><div><h3>الاختبارات النهائية</h3><p>رقم الجلوس واللجنة والمقر وجدول الاختبارات</p></div></div>
    <div className="exam-semesters" role="tablist">{SEMESTERS.map(([n,label])=><button key={n} type="button" role="tab" aria-selected={semester===n} className={semester===n?"active":""} onClick={()=>setSemester(n)}>{label}</button>)}</div>
    {error?<div className="notice error">{error}</div>:!data?<div className="empty">جارٍ تحميل بطاقة الاختبارات...</div>:<>
      {term?.seat?<SeatCard data={data} term={term}/>:<div className="empty">لم تُعلن بيانات اللجان وأرقام الجلوس لهذا الفصل بعد. ستظهر البطاقة هنا فور اعتمادها.</div>}
      {!!term?.schedule.length&&<div className="exam-schedule"><h4>جدول الاختبارات — {data.student.grade_name}</h4>
        <ul>{term.schedule.map(e=><li key={e.date+e.subject} className={e===next?"next":e.date<today()?"done":""}>
          <div><b>{weekday(e.date)}</b><small>{e.hijri} هـ</small></div>
          <div><strong>{e.subject}</strong>{e.central&&<i>مركزي</i>}{e===next&&<em>{inDays(daysTo(e.date))}</em>}</div>
          <div className="exam-time"><span>من <b>{e.from}</b></span><span>إلى <b>{e.to}</b></span></div>
        </li>)}</ul></div>}
      {!!term?.seat&&!!term.instructions.length&&<div className="exam-rules"><h4>تعليمات الاختبار</h4><ul>{term.instructions.map(x=><li key={x}>{x}</li>)}</ul></div>}
      {term?.seat&&<button type="button" className="btn primary exam-print" onClick={()=>window.print()}>طباعة البطاقة</button>}
    </>}
  </section>;
}
