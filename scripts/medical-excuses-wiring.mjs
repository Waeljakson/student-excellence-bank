// Medical excuses: guardian upload tab + staff review tab, MISHKAT (الشعلة) only. Idempotent.
import {readFileSync,writeFileSync} from "node:fs";
function edit(path,steps){
  let s=readFileSync(path,"utf8");
  for(const[done,anchor,next]of steps){
    if(s.includes(done))continue;
    if(!s.includes(anchor))throw new Error(`medical-excuses-wiring: anchor missing in ${path}: ${anchor.slice(0,60)}`);
    s=s.replace(anchor,()=>next);
  }
  writeFileSync(path,s);
}
let a='import {AssessmentResultsInline} from "./AssessmentResultsInline";';
const child='studentId={c.id} studentNo={identityMode?c.student_no:undefined} schoolCode={identityMode?(schoolCode||data?.school_code):undefined} token={tokenMode?token:undefined}';
const exams='{isMishkatShoula&&<button className={tab==="final-exams"?"active":""} onClick={()=>setTab("final-exams")}>الاختبارات النهائية</button>}';
const results='{tab==="assessments"&&<AssessmentResultsInline children={[c]}/>}';
edit("src/GuardianPortal.tsx",[
  ['from "./MedicalExcuses"',a,a+'\nimport {GuardianMedicalExcuses} from "./MedicalExcuses";'],
  ['"overview"|"medical-excuses"','useState<"overview"|','useState<"overview"|"medical-excuses"|'],
  ['setTab("medical-excuses")',exams,exams+'\n          {isMishkatShoula&&<button className={tab==="medical-excuses"?"active":""} onClick={()=>setTab("medical-excuses")}>رفع عذر طبي</button>}'],
  ['<GuardianMedicalExcuses',results,`{tab==="medical-excuses"&&isMishkatShoula&&<GuardianMedicalExcuses key={c.id} ${child}/>}\n        ${results}`],
]);
a='import ReferralCenter from "./ReferralCenter";';
const count='const [referralCount,setReferralCount]=useState(0);';
const loadRef='if(handlesReferrals){try{const rows=await rpc<any[]>("api_student_referrals"';
const nav='nav.push(["guardian-notifications-report","تقرير إشعارات ولي الأمر","✉"]);';
const listen='window.addEventListener("behavioral-status-changed",loadIndicators);';
const unlisten='window.removeEventListener("behavioral-status-changed",loadIndicators);';
edit("src/App.tsx",[
  ['from "./MedicalExcuses"',a,a+'\nimport MedicalExcuses from "./MedicalExcuses";'],
  ['| "medical-excuses"','type Tab = "dashboard"','type Tab = "dashboard" | "medical-excuses"'],
  ['setExcuseCount]',count,count+'\n  const [excuseCount,setExcuseCount]=useState(0);\n  const handlesExcuses=profile.school_code==="MISHKAT"&&handlesReferrals;'],
  ['setExcuseCount(',loadRef,'if(handlesExcuses){try{const rows=await rpc<any[]>("api_medical_excuses_staff");if(alive)setExcuseCount(Array.isArray(rows)?rows.filter(x=>x.status==="PENDING").length:0)}catch{}}\n      '+loadRef],
  ['addEventListener("medical-excuses-changed"',listen,listen+'window.addEventListener("medical-excuses-changed",loadIndicators);'],
  ['removeEventListener("medical-excuses-changed"',unlisten,unlisten+'window.removeEventListener("medical-excuses-changed",loadIndicators);'],
  ['nav.push(["medical-excuses"',nav,nav+'\n  if(handlesExcuses) nav.push(["medical-excuses","الأعذار الطبية","✚"]);'],
  ['<MedicalExcuses/>','{tab==="referrals"&&<ReferralCenter','{tab==="medical-excuses"&&<MedicalExcuses/>} {tab==="referrals"&&<ReferralCenter'],
]);
console.log("medical-excuses-wiring: ready");
