import {readFileSync,writeFileSync} from "node:fs";

const path="src/App.tsx";
let s=readFileSync(path,"utf8");

const importLine='import GuardianNotificationReport from "./GuardianNotificationReport";';
if(!s.includes(importLine)){
  const marker='import StudentFollowupNotebook from "./StudentFollowupNotebook";';
  if(!s.includes(marker))throw new Error("guardian-notification-report-wiring: import marker missing");
  s=s.replace(marker,marker+"\n"+importLine);
}

s=s.replace(/type Tab = ([^;]+);/,m=>{
  if(m.includes('"guardian-notifications-report"'))return m;
  return m.slice(0,-1)+' | "guardian-notifications-report";';
});

const navLine='  if(profile.school_code==="MISHKAT"&&profile.roles?.some(r=>["SUPER_ADMIN","SCHOOL_ADMIN","PRINCIPAL","VICE_PRINCIPAL","GUIDANCE_COUNSELOR"].includes(r))) nav.push(["guardian-notifications-report","تقرير إشعارات ولي الأمر","✉"]);';
if(!s.includes(navLine)){
  const marker='  if(profile.roles?.some(r=>["TEACHER","VICE_PRINCIPAL","GUIDANCE_COUNSELOR","SUPER_ADMIN"].includes(r))) nav.push(["followup","دفتر المتابعة","▤"]);';
  if(!s.includes(marker))throw new Error("guardian-notification-report-wiring: nav marker missing");
  s=s.replace(marker,marker+"\n"+navLine);
}

const render=' {tab==="guardian-notifications-report"&&profile.school_code==="MISHKAT"&&profile.roles?.some(r=>["SUPER_ADMIN","SCHOOL_ADMIN","PRINCIPAL","VICE_PRINCIPAL","GUIDANCE_COUNSELOR"].includes(r))&&<GuardianNotificationReport/>}';
if(!s.includes('tab==="guardian-notifications-report"')){
  const marker='{tab==="followup"&&<StudentFollowupNotebook roles={profile.roles}/>}';
  if(!s.includes(marker))throw new Error("guardian-notification-report-wiring: render marker missing");
  s=s.replace(marker,marker+render);
}

if(!s.includes(navLine)||!s.includes('tab==="guardian-notifications-report"')){
  throw new Error("guardian-notification-report-wiring: feature not wired");
}

writeFileSync(path,s);
console.log("guardian-notification-report-wiring: ready");
