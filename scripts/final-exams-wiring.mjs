// Final exams tab: student portal + guardian portal, MISHKAT (الشعلة) only. Idempotent.
import {readFileSync,writeFileSync} from "node:fs";
function edit(path,steps){
  let s=readFileSync(path,"utf8");
  for(const[done,anchor,next]of steps){
    if(s.includes(done))continue;
    if(!s.includes(anchor))throw new Error(`final-exams-wiring: anchor missing in ${path}: ${anchor.slice(0,60)}`);
    s=s.replace(anchor,()=>next);
  }
  writeFileSync(path,s);
}
const IMPORT='import FinalExams,{FinalExamHomeCard} from "./FinalExams";';
let a='import AssessmentStudentPanel from "./AssessmentStudentPanel";';
edit("src/StudentPortal.tsx",[
  [IMPORT,a,a+"\n"+IMPORT],
  ['|"final-exams"','type StudentTab="home"|','type StudentTab="home"|"final-exams"|'],
  ['id:"final-exams"','{id:"home",label:"الرئيسية",icon:"⌂"},','{id:"home",label:"الرئيسية",icon:"⌂"},\n    ...(data.school_code==="MISHKAT"?[{id:"final-exams" as const,label:"الاختبارات النهائية",icon:"✍"}]:[]),'],
  ['<FinalExamHomeCard','{data.school_code==="MISHKAT"&&<AssessmentAnnouncementBanner/>}','{data.school_code==="MISHKAT"&&<FinalExamHomeCard onOpen={()=>setTab("final-exams")}/>}\n          {data.school_code==="MISHKAT"&&<AssessmentAnnouncementBanner/>}'],
  ['<FinalExams/>','{tab==="assessments"&&<AssessmentStudentPanel/>}','{tab==="assessments"&&<AssessmentStudentPanel/>}\n{tab==="final-exams"&&data.school_code==="MISHKAT"&&<FinalExams/>}'],
]);
a='import {AssessmentResultsInline} from "./AssessmentResultsInline";';
const child='studentId={c.id} studentNo={identityMode?c.student_no:undefined} schoolCode={identityMode?(schoolCode||data?.school_code):undefined} token={tokenMode?token:undefined}';
const ov='<button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")}>الرئيسية</button>';
const banner='{tab==="overview"&&isMishkatShoula&&<AssessmentAnnouncementBanner/>}';
const results='{tab==="assessments"&&<AssessmentResultsInline children={[c]}/>}';
edit("src/GuardianPortal.tsx",[
  [IMPORT,a,a+"\n"+IMPORT],
  ['"overview"|"final-exams"','useState<"overview"|','useState<"overview"|"final-exams"|'],
  ['setTab("final-exams")}>',ov,ov+'\n          {isMishkatShoula&&<button className={tab==="final-exams"?"active":""} onClick={()=>setTab("final-exams")}>الاختبارات النهائية</button>}'],
  ['<FinalExamHomeCard',banner,`{tab==="overview"&&isMishkatShoula&&<FinalExamHomeCard ${child} onOpen={()=>setTab("final-exams")}/>}\n        ${banner}`],
  ['<FinalExams studentId',results,`{tab==="final-exams"&&isMishkatShoula&&<FinalExams ${child}/>}\n        ${results}`],
]);
console.log("final-exams-wiring: ready");
