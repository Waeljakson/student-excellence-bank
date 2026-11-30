import {readFileSync,writeFileSync,existsSync} from "node:fs";

function update(path,transform){
  if(!existsSync(path))throw Error("Missing file: "+path);
  const before=readFileSync(path,"utf8");
  const after=transform(before);
  if(after!==before){writeFileSync(path,after);console.log("assessment-nonresponders-wiring updated",path)}
}
function insertOnce(source,content,anchor,where="before"){
  if(source.includes(content))return source;
  if(!source.includes(anchor))throw Error("Anchor missing: "+anchor.slice(0,120));
  return source.replace(anchor,where==="after"?anchor+content:content+anchor);
}

update("src/AssessmentAdmin.tsx",source=>{
  let s=source;
  s=insertOnce(s,
    'import AssessmentNonrespondersReport from "./AssessmentNonrespondersReport";\n',
    'import GamingAssessmentReport from "./GamingAssessmentReport";'
  );

  const reportAnchor='{sc.code==="GAMING_USE_V1"&&<GamingAssessmentReport data={data} schoolName={schoolName}/>}';
  const reportMarker='<AssessmentNonrespondersReport scaleId={sc.id} schoolName={schoolName}/>';
  if(!s.includes(reportMarker)){
    if(!s.includes(reportAnchor))throw Error("Gaming report render anchor missing");
    s=s.replace(reportAnchor,reportAnchor+'\n   {sc.code==="GAMING_USE_V1"&&'+reportMarker+'}');
  }
  return s;
});
console.log("assessment-nonresponders-wiring: ready");