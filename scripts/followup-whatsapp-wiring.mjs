import {readFileSync,writeFileSync,existsSync} from "node:fs";

const path="src/StudentFollowupNotebook.tsx";
if(!existsSync(path))throw new Error("followup-whatsapp-wiring: StudentFollowupNotebook.tsx missing");
let s=readFileSync(path,"utf8");

if(!s.includes('import {kickFollowupWhatsappDispatch} from "./whatsapp-dispatch";')){
  const anchor='import {niceError,rpc} from "./client";';
  if(!s.includes(anchor))throw new Error("followup-whatsapp-wiring: client import anchor missing");
  s=s.replace(anchor,anchor+'\\nimport {kickFollowupWhatsappDispatch} from "./whatsapp-dispatch";');
}

if(!s.includes('api_add_student_followup_note",{p_student_id:studentId,p_kind:kind,p_category_ar:category,p_note_text:text});kickFollowupWhatsappDispatch();')){
  s=s.replace(
    'await rpc("api_add_student_followup_note",{p_student_id:studentId,p_kind:kind,p_category_ar:category,p_note_text:text});setText("");',
    'await rpc("api_add_student_followup_note",{p_student_id:studentId,p_kind:kind,p_category_ar:category,p_note_text:text});kickFollowupWhatsappDispatch();setText("");'
  );
}
if(!s.includes('api_add_class_followup_note",{p_class_id:classId,p_kind:kind,p_category_ar:category,p_note_text:text});kickFollowupWhatsappDispatch();')){
  s=s.replace(
    'const r=await rpc<any>("api_add_class_followup_note",{p_class_id:classId,p_kind:kind,p_category_ar:category,p_note_text:text});setText("");',
    'const r=await rpc<any>("api_add_class_followup_note",{p_class_id:classId,p_kind:kind,p_category_ar:category,p_note_text:text});kickFollowupWhatsappDispatch();setText("");'
  );
}

if(!s.includes("kickFollowupWhatsappDispatch"))throw new Error("followup-whatsapp-wiring: dispatch call missing");
writeFileSync(path,s);
console.log("followup-whatsapp-wiring: ready");
