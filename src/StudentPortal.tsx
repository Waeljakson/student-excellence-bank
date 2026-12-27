import { FormEvent, useEffect, useState } from "react";
import {isAppActive} from "./neon-sync";
import { forceSignOut, neon, niceError, prepareAuthenticatedSession, rpc } from "./client";
import { readDataCache, writeDataCache, sameCacheVersion, type CacheVersions } from "./data-cache";
import "./feature-upgrade.css";
import "./student-account.css";
import StudentPrograms from "./StudentPrograms";
import StudentRedemptionPanel from "./StudentRedemptionPanel";
import PeriodNoticeCelebration from "./PeriodNoticeCelebration";
import Phase2ExperiencePanel from "./Phase2ExperiencePanel";
import PeriodNoticeViewer from "./PeriodNoticeViewer";
import AssessmentStudentPanel from "./AssessmentStudentPanel";
import FinalExams,{FinalExamHomeCard} from "./FinalExams";
import AssessmentAnnouncementBanner from "./AssessmentAnnouncementBanner";
import StudentFollowupPanel from "./StudentFollowupPanel";
import MedalsPanel,{type Medal} from "./MedalsPanel";
import "./redemption.css";
import "./targeted-competitions.css";

const SCHOOL_LOGO = `${import.meta.env.BASE_URL}school-logo.png`;
const GUIDANCE_LOGO = `${import.meta.env.BASE_URL}guidance-logo.png`;

type PortalAnnouncement={ id:string; title_ar:string; body_ar:string; starts_at:string; ends_at?:string|null; announcement_type?:string; criteria?:string[]; target_class_ids?:string[] };
type FollowupNote={ id:string; subject_ar?:string; note_kind?:string; category_ar?:string; note_text:string; note_date:string; teacher_name?:string };
type PortalData = {
  school_id?: string;
  school_name?: string;
  school_code?: string;
  student: { id:string; student_no:string; name:string; grade_name:string; class_name:string; points:number; value_sar:number; avatar?:string|null };
  checks: Array<{ id:string; serial_no:string; points:number; reason:string; status:string; approval_status:string; issued_at:string; rule_name:string; issuer_name:string; reversed_at?:string|null; reversal_reason?:string|null }>;
  medals?: Medal[];
  achievement_rewards?: Array<{ id:string; serial_no:string; points:number; reason:string; status:string; approval_status:string; issued_at:string; rule_name:string; issuer_name:string; reversed_at?:string|null; reversal_reason?:string|null }>;
  announcements: PortalAnnouncement[];
  followup_notes: FollowupNote[];
};
type StudentTab="home"|"final-exams"|"competitions"|"rewards"|"medals"|"followup"|"checks"|"announcements"|"period-notices"|"assessments"|"period-notices"|"account";

function date(v?:string|null){return v?new Date(v).toLocaleDateString("ar-SA",{year:"numeric",month:"long",day:"numeric"}):"—"}
function authError(result:any){if(result?.error)throw new Error(result.error.message||result.error.code||"تعذر تنفيذ العملية")}

async function prepareAvatar(file:File){
  if(!file.type.startsWith("image/"))throw new Error("اختر ملف صورة فقط.");
  if(file.size>5*1024*1024)throw new Error("حجم الصورة الأصلي يجب ألا يتجاوز 5 ميجابايت.");
  const source=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(new Error("تعذر قراءة الصورة."));r.readAsDataURL(file)});
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error("تعذر فتح الصورة."));i.src=source});
  const size=360;const canvas=document.createElement("canvas");canvas.width=size;canvas.height=size;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("تعذر تجهيز الصورة.");
  const scale=Math.max(size/img.width,size/img.height);const w=img.width*scale;const h=img.height*scale;ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);
  return canvas.toDataURL("image/jpeg",0.78);
}

export default function StudentPortal({cacheUserId=""}:{cacheUserId?:string}){
  const[data,setData]=useState<PortalData|null>(null);const[error,setError]=useState("");const[medals,setMedals]=useState<Medal[]>([]);const[achievementRewards,setAchievementRewards]=useState<PortalData["checks"]>([]);
  const[tab,setTab]=useState<StudentTab>("home");
  const[photoBusy,setPhotoBusy]=useState(false);const[photoMsg,setPhotoMsg]=useState("");
  const[currentPassword,setCurrentPassword]=useState("");const[newPassword,setNewPassword]=useState("");const[confirmPassword,setConfirmPassword]=useState("");const[passwordBusy,setPasswordBusy]=useState(false);const[passwordMsg,setPasswordMsg]=useState("");

  async function load(force=false){
    const scope=cacheUserId?"student:"+cacheUserId:"";
    const cached=scope?readDataCache<any>(scope):null;
    if(!force&&cached?.data?.portal&&!data){
      const cachedPortal=cached.data.portal as PortalData;
      setData(cachedPortal);
      if(Array.isArray(cachedPortal.medals))setMedals(cachedPortal.medals);
      if(Array.isArray(cachedPortal.achievement_rewards))setAchievementRewards(cachedPortal.achievement_rewards);
    }
    setError("");
    try{
      const versions=await rpc<CacheVersions>("api_student_cache_version");
      if(!force&&cached?.data?.portal&&Array.isArray(cached.data.portal.followup_notes)&&Array.isArray(cached.data.portal.medals)&&Array.isArray(cached.data.portal.achievement_rewards)&&sameCacheVersion(cached.versions,versions,"student_portal")){const cachedPortal=cached.data.portal as PortalData;setData(cachedPortal);setMedals(cachedPortal.medals||[]);setAchievementRewards(cachedPortal.achievement_rewards||[]);return}
      const fresh=await rpc<PortalData>("api_student_portal");
      setData(fresh);
      if(Array.isArray(fresh.medals))setMedals(fresh.medals);
      if(Array.isArray(fresh.achievement_rewards))setAchievementRewards(fresh.achievement_rewards);
      if(scope)writeDataCache(scope,{...(cached?.versions||{}),student_portal:versions.student_portal},{...(cached?.data||{}),portal:fresh});
    }catch(e){if(cached?.data?.portal)setData(cached.data.portal as PortalData);else setError(niceError(e))}
  }
  useEffect(()=>{void load()},[cacheUserId]);
  async function loadRecognition(){
    if(!data?.student?.id)return;
    let recognitionLoaded=false;
    for(let attempt=0;attempt<4;attempt++){
      try{
        if(attempt>0)await prepareAuthenticatedSession(3);
        const result=await rpc<{medals?:Medal[];achievement_rewards?:PortalData["checks"]}>("api_student_recognition");
        setMedals(Array.isArray(result?.medals)?result.medals:[]);
        setAchievementRewards(Array.isArray(result?.achievement_rewards)?result.achievement_rewards:[]);
        recognitionLoaded=true;
        break;
      }catch{
        if(attempt<3)await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
      }
    }
    if(recognitionLoaded)return;
    try{
      await prepareAuthenticatedSession(3);
      const rows=await rpc<Medal[]>("api_student_medals");
      setMedals(Array.isArray(rows)?rows:[]);
    }catch{}
  }

  useEffect(()=>{
    if(!data?.student?.id)return;
    let active=true;
    let checking=false;
    let lastCheck=0;
    const refresh=async(force=false)=>{
      if(!active||checking||(!force&&!isAppActive()))return;
      if(!force&&Date.now()-lastCheck<120000)return;
      lastCheck=Date.now();
      checking=true;
      try{await loadRecognition()}finally{checking=false}
    };
    void refresh(true);
    const onFocus=()=>void refresh();
    const onVisible=()=>{if(document.visibilityState==="visible")void refresh()};
    window.addEventListener("focus",onFocus);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{
      active=false;
      window.removeEventListener("focus",onFocus);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[data?.student?.id]);

  async function uploadPhoto(e:React.ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];if(!file)return;setPhotoBusy(true);setPhotoMsg("");
    try{const image=await prepareAvatar(file);const result=await neon.auth.updateUser({image});authError(result);await load(true);setPhotoMsg("تم تحديث صورتك الشخصية.");}
    catch(err){setPhotoMsg(niceError(err))}finally{setPhotoBusy(false);e.target.value=""}
  }

  async function changePassword(e:FormEvent){
    e.preventDefault();setPasswordMsg("");
    if(newPassword.length<8){setPasswordMsg("كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف.");return}
    if(newPassword!==confirmPassword){setPasswordMsg("تأكيد كلمة المرور غير مطابق.");return}
    if(currentPassword===newPassword){setPasswordMsg("اختر كلمة مرور جديدة مختلفة عن الحالية.");return}
    setPasswordBusy(true);
    try{const result=await neon.auth.changePassword({currentPassword,newPassword,revokeOtherSessions:true});authError(result);setCurrentPassword("");setNewPassword("");setConfirmPassword("");setPasswordMsg("تم تغيير كلمة المرور بنجاح. استخدم كلمة المرور الجديدة في الدخول القادم.");}
    catch(err){setPasswordMsg(niceError(err))}finally{setPasswordBusy(false)}
  }

  if(error)return <div className="full-center"><div className="pending-card"><h1>تعذر تحميل بوابة الطالب</h1><p>{error}</p><button className="btn ghost" onClick={()=>void forceSignOut()}>تسجيل الخروج</button></div></div>;
  if(!data)return <div className="full-center"><div className="loader"/><p>جارٍ تحميل بوابة الطالب...</p></div>;

  const s=data.student;
  const allowsPeriodNotices=data.school_code==="MISHKAT";
  const competitions=data.announcements.filter(a=>a.announcement_type==="TARGETED_COMPETITION");
  const announcements=data.announcements.filter(a=>a.announcement_type!=="TARGETED_COMPETITION");
  const activeNotes=data.followup_notes||[];
  const recentNote=activeNotes[0];
  const allChecks=[...(data.checks||[]),...achievementRewards].sort((a,b)=>new Date(b.issued_at).getTime()-new Date(a.issued_at).getTime());
  const recentCheck=allChecks[0];

  const tabs:Array<{id:StudentTab;label:string;icon:string;count?:number}>=[
    {id:"home",label:"الرئيسية",icon:"⌂"},
    ...(data.school_code==="MISHKAT"?[{id:"final-exams" as const,label:"الاختبارات النهائية",icon:"✍"}]:[]),
    {id:"competitions",label:"المسابقات",icon:"★",count:competitions.length},
    {id:"rewards",label:"المكافآت",icon:"◆"},
    {id:"medals",label:"ميداليات",icon:"🏅",count:medals.length},
    {id:"followup",label:"ملاحظات المعلمين",icon:"✎",count:activeNotes.length},
    {id:"checks",label:"شيكات التميز",icon:"✓",count:allChecks.length},
    {id:"announcements",label:"الإعلانات",icon:"◉",count:announcements.length},
         ...(allowsPeriodNotices?[{id:"period-notices" as const,label:"إشعارات النتائج",icon:"▤"}]:[]),
    {id:"assessments" as const,label:"المقاييس",icon:"◫"},
{id:"account",label:"حسابي",icon:"⚙"}
  ];

  return <div className="student-portal">
    {allowsPeriodNotices&&<PeriodNoticeCelebration mode="student" loadOwn/>}
    <header className="student-portal-head">
      <div className="student-brand"><div className="logos"><img src={SCHOOL_LOGO}/><img src={GUIDANCE_LOGO}/></div><div><span>{data.school_name||"مدارس المشكاة الأهلية"}</span><h1>بوابة الطالب — بنك التميز</h1></div></div>
      <button className="btn ghost" onClick={()=>void forceSignOut()}>تسجيل الخروج</button>
    </header>

    <main className="student-portal-content">
      <section className="student-welcome student-profile-welcome">
        <div className="student-profile-main">
          <div className="student-avatar">{s.avatar?<img src={s.avatar} alt="الصورة الشخصية"/>:<span>{s.name?.trim()?.charAt(0)||"ط"}</span>}</div>
          <div><span>أهلًا بك</span><h2>{s.name}</h2><p>{s.grade_name} — فصل {s.class_name} · رقم الطالب {s.student_no}</p></div>
        </div>
        <div className="student-balance"><small>رصيدك الحالي</small><strong>{Number(s.points).toLocaleString("ar-SA")}</strong><span>نقطة · {Number(s.value_sar).toLocaleString("ar-SA")} ر.س</span></div>
      </section>

      <nav className="student-tabs" aria-label="أقسام بوابة الطالب">
        {tabs.map(x=><button key={x.id} className={tab===x.id?"active":""} onClick={()=>{setTab(x.id);if(x.id==="medals"||x.id==="checks")void loadRecognition()}}>
          <span className="student-tab-icon">{x.icon}</span>
          <span>{x.label}</span>
          {typeof x.count==="number"&&<b>{x.count}</b>}
        </button>)}
      </nav>

      <div className="student-tab-content">
        {tab==="home"&&<>
          {data.school_code==="MISHKAT"&&<FinalExamHomeCard onOpen={()=>setTab("final-exams")}/>}
          {data.school_code==="MISHKAT"&&<AssessmentAnnouncementBanner/>}
          <Phase2ExperiencePanel mode="student" studentId={s.id}/>
          <section className="student-home-stats">
            <button onClick={()=>setTab("checks")}><span>رصيد التميز</span><strong>{Number(s.points).toLocaleString("ar-SA")}</strong><small>نقطة</small></button>
            <button onClick={()=>setTab("checks")}><span>شيكات التميز</span><strong>{allChecks.length}</strong><small>عملية</small></button>
            <button onClick={()=>setTab("followup")}><span>ملاحظات المعلمين</span><strong>{activeNotes.length}</strong><small>ملاحظة</small></button>
            <button onClick={()=>setTab("competitions")}><span>المسابقات الحالية</span><strong>{competitions.length}</strong><small>مسابقة</small></button>
          </section>

          <section className="student-home-grid">
            <article className="portal-panel student-home-card">
              <div className="portal-panel-title"><div><h3>آخر ملاحظة من المعلمين</h3><p>أحدث متابعة مسجلة لك</p></div><button className="student-link-btn" onClick={()=>setTab("followup")}>عرض الكل</button></div>
              {recentNote?<div className={`guardian-note ${String(recentNote.note_kind||"general").toLowerCase()}`}><div><b>{recentNote.subject_ar||"متابعة"}</b><span>{String(recentNote.note_kind||"").toUpperCase()==="HOMEWORK"?"واجبات":(recentNote.category_ar||"ملاحظة")}</span></div><p>{recentNote.note_text}</p><small>{new Date(recentNote.note_date).toLocaleDateString("ar-SA")} · {recentNote.teacher_name}</small></div>:<div className="empty">لا توجد ملاحظات مسجلة لك حتى الآن.</div>}
            </article>

            <article className="portal-panel student-home-card">
              <div className="portal-panel-title"><div><h3>آخر شيك تميز</h3><p>أحدث نقاط حصلت عليها</p></div><button className="student-link-btn" onClick={()=>setTab("checks")}>عرض الكل</button></div>
              {recentCheck?<div className={recentCheck.status==="REVERSED"?"student-check-card reversed":"student-check-card"}><div><b>{recentCheck.rule_name}</b><small>{recentCheck.reason}</small><em>{date(recentCheck.issued_at)} · {recentCheck.issuer_name}</em></div><strong>{recentCheck.status==="REVERSED"?"−":"+"}{recentCheck.points}</strong><span>{recentCheck.serial_no}</span></div>:<div className="empty">لم يصدر لك أي شيك تميز حتى الآن.</div>}
            </article>
          </section>
        </>}

        {tab==="competitions"&&<StudentPrograms competitions={competitions} student={s}/>}
        {tab==="rewards"&&<StudentRedemptionPanel/>}
        {tab==="medals"&&<MedalsPanel medals={medals}/>}
        {tab==="followup"&&<StudentFollowupPanel notes={activeNotes}/>}

        {tab==="checks"&&<section className="portal-panel">
          <div className="portal-panel-title"><div><h3>شيكات ونقاط التميز الخاصة بي</h3><p>جميع الشيكات ومكافآت الإنجازات المسجلة على حسابك</p></div><span>{allChecks.length}</span></div>
          {allChecks.length?<div className="student-checks">{allChecks.map(c=><div className={c.status==="REVERSED"?"student-check-card reversed":c.status==="BONUS"?"student-check-card achievement-bonus":"student-check-card"} key={c.id}><div><b>{c.rule_name}</b><small>{c.reason}</small><em>{date(c.issued_at)} · {c.issuer_name}</em>{c.status==="BONUS"&&<div className="student-achievement-tag">مكافأة إنجاز معتمدة</div>}{c.status==="REVERSED"&&<div className="student-check-reversed-note"><b>تم إيقاف الشيك بواسطة المعلم: {c.issuer_name}</b><span>{c.reversal_reason||"تم إيقاف الشيك بواسطة المعلم المصدر"} · {date(c.reversed_at)}</span></div>}</div><strong>{c.status==="REVERSED"?"−":"+"}{c.points}</strong><span>{c.serial_no}</span></div>)}</div>:<div className="empty">لم تُسجل لك شيكات أو مكافآت تميز حتى الآن.</div>}
        </section>}

        {tab==="announcements"&&<section className="portal-panel">
          <div className="portal-panel-title"><div><h3>الإعلانات العامة</h3><p>آخر إعلانات المدرسة الموجهة للطلاب</p></div><span>{announcements.length}</span></div>
          {announcements.length?<div className="announcement-list">{announcements.map(a=><div className="announcement-card" key={a.id}><span>إعلان</span><h4>{a.title_ar}</h4><p>{a.body_ar}</p><small>تاريخ الإعلان: {date(a.starts_at)}{a.ends_at?` · حتى ${date(a.ends_at)}`:""}</small></div>)}</div>:<div className="empty">لا توجد إعلانات عامة حاليًا.</div>}
        </section>}

                 {allowsPeriodNotices&&tab==="period-notices"&&<PeriodNoticeViewer schoolName={data.school_name}/>}
{tab==="assessments"&&<AssessmentStudentPanel/>}
{tab==="final-exams"&&data.school_code==="MISHKAT"&&<FinalExams/>}
{tab==="account"&&<section className="portal-panel student-account-panel">
          <div className="portal-panel-title"><div><h3>إعدادات حسابي</h3><p>الصورة الشخصية وكلمة المرور</p></div><span>⚙</span></div>
          <div className="student-account-grid">
            <div className="student-photo-settings"><div className="student-avatar large">{s.avatar?<img src={s.avatar} alt="الصورة الشخصية"/>:<span>{s.name?.trim()?.charAt(0)||"ط"}</span>}</div><div><h4>صورتي الشخصية</h4><p>اختر صورة واضحة. سيتم قصها وضغطها تلقائيًا.</p><label className={`btn primary upload-avatar-btn ${photoBusy?"disabled":""}`}>{photoBusy?"جارٍ حفظ الصورة...":"اختيار صورة"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={uploadPhoto}/></label>{photoMsg&&<div className="notice compact-notice">{photoMsg}</div>}</div></div>
            <form className="student-password-form form-stack" onSubmit={changePassword}><h4>تغيير كلمة المرور</h4><label>كلمة المرور الحالية<input type="password" autoComplete="current-password" required value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)}/></label><label>كلمة المرور الجديدة<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={e=>setNewPassword(e.target.value)}/></label><label>تأكيد كلمة المرور الجديدة<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button className="btn primary" disabled={passwordBusy}>{passwordBusy?"جارٍ التغيير...":"تغيير كلمة المرور"}</button>{passwordMsg&&<div className="notice compact-notice">{passwordMsg}</div>}</form>
          </div>
        </section>}
      </div>

      <p className="student-security-note">بيانات الدخول شخصية ولا يجب مشاركتها. لا تظهر لك إلا البيانات والمسابقات المرتبطة بحسابك وفصلك.</p>
    </main>
  </div>;
}
