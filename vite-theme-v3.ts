import type {Plugin} from "vite";
/**
 * Design v3. Applied while bundling so the long prebuild script chain keeps finding the
 * original source it expects. A missing anchor fails the build instead of shipping half a design.
 * Set THEME_V3 to false to return to the previous look.
 */
const THEME_V3=true;
type Step=[string|RegExp,string|((...m:string[])=>string)];
const G='import {Icon,Guilloche,ChequeArt,Coin,CountUp,DashboardHero,Podium,TabJump,coinBurst} from "./ui/Graphics";\n';
const NAV_BTN=/(<button className=\{tab==="([a-z-]+)"\?"active":""\} onClick=\{[^<]*?\}>)([^<{]+)<\/button>/g;

const EDITS:Record<string,Step[]>={
  "src/main.tsx":[['import "./executive-ui-v2.css";','import "./executive-ui-v2.css";\nimport "./ui/theme-v3.css";']],
  "src/App.tsx":[
    ['import QRCode from "qrcode";',G+'import SideNav from "./ui/SideNav";\nimport QRCode from "qrcode";'],
    [/<div className="app-shell"><aside className="sidebar">.*?<\/aside>/s,'<div className="app-shell sx-shell"><SideNav profile={profile} schoolName={schoolName} items={nav} tab={tab} setTab={setTab} badges={{referrals:referralCount,"medical-excuses":excuseCount}} logo={SCHOOL_LOGO} onSignOut={()=>void forceSignOut()}/>'],
    [/<section className="dashboard-showcase">.*?<\/section>/s,'<DashboardHero today={Number(data.today_points)||0} pointValue={Number(data.point_value_sar)||0} last={checks[0]} teacher={isTeacher}/>'],
    ['بيانات مباشرة وآمنة من Neon','ملخص اليوم في مدرستك'],
    ['<div className="dashboard-kpi-icon">{icon}</div>','<div className="dashboard-kpi-icon"><Icon name={icon}/></div>'],
    ['<strong>{Number(value).toLocaleString("ar-SA")}</strong>','<strong><CountUp value={Number(value)}/></strong>'],
    ['<div className="rank-list">{data.students.slice(0,10).map((s,i)=><div className="rank" key={s.id}><span>{i+1}</span>','<Podium rows={data.students}/><div className="rank-list">{data.students.slice(3,10).map((s,i)=><div className="rank" key={s.id}><span>{i+4}</span>'],
    ['<span>مكافأة</span><h3>{r.name_ar}</h3>','<Icon name="rewards"/><h3>{r.name_ar}</h3>'],
    ['setMessage("تم إصدار شيك التميز وتحديث محفظة الطالب.");','setMessage("تم إصدار شيك التميز وتحديث محفظة الطالب.");coinBurst();'],
    ['"teacher" | "student">("password")','"teacher" | "student">(()=>new URLSearchParams(window.location.search).get("token")?"password":"student")'],
    ['>دخول الإدارة</button>','><Icon name="admin"/>الإدارة</button>'],
    ['>دخول الهيئة</button>','><Icon name="teacher-stats"/>المعلمون والهيئة</button>'],
    ['>دخول الطالب</button>','><Icon name="students"/>الطالب</button>'],
    ['{mode==="password"&&<AdminPasswordReset/>}','{mode==="password"&&<details className="sx-forgot" open={!!new URLSearchParams(window.location.search).get("token")}><summary>نسيت كلمة المرور؟</summary><AdminPasswordReset/></details>}'],
    [/<div className="auth-page">\s*<div className="auth-brand">/,'<div className="auth-page"><Guilloche x={.3} y={.55} size={1.25}/><div className="auth-brand">'],
    ['<p>منصة إلكترونية لإصدار شيكات التميز وإدارة نقاط الطلاب ومكافآتهم.</p>','<p>اجتهد، اجمع نقاطك، واستبدلها بالمكافآت.</p><ChequeArt name="كل طالب مجتهد" points={40} reason="التميز في الدراسة والسلوك"/>'],
  ],
  "src/StudentPortal.tsx":[
    ['import "./feature-upgrade.css";',G+'import "./feature-upgrade.css";'],
    ['<section className="student-welcome student-profile-welcome">','<section className="student-welcome student-profile-welcome"><Guilloche x={.2} y={.5} size={1.1}/>'],
    [/<div className="student-balance">(<small>[^<]*<\/small>)<strong>\{Number\(s\.points\)\.toLocaleString\("ar-SA"\)\}<\/strong>/,(_,a)=>`<div className="student-balance"><Coin size={62}/>${a}<strong><CountUp value={Number(s.points)}/></strong>`],
    ['<span className="student-tab-icon">{x.icon}</span>','<span className="student-tab-icon"><Icon name={x.id}/></span>'],
    [/<\/nav>\s*<div className="student-tab-content">/,'</nav><TabJump/>\n      <div className="student-tab-content">'],
  ],
  "src/GuardianPortal.tsx":[
    ['import {forceSignOut,',G+'import {forceSignOut,'],
    [NAV_BTN,(_,open,id,label)=>`${open}<Icon name="${id}"/><span>${label}</span></button>`],
    ['<section className="guardian-student-card">','<section className="guardian-student-card"><Guilloche x={.2} y={.5} size={1.1}/>'],
    ['<strong>{Number(c.points||0).toLocaleString("ar-SA")}</strong>','<strong><CountUp value={Number(c.points||0)}/></strong>'],
    ['<DailyFollowup child={c}/>','{tab==="overview"&&<DailyFollowup child={c}/>}'],
    ['{trip&&<section','{tab==="overview"&&trip&&<section'],
  ],
  "src/GuardianLogin.tsx":[
    ['import GuardianPortal from',G+'import GuardianPortal from'],
    [/return <div className="auth-page">\s*<div className="auth-brand guardian-public-brand">/,'return <div className="auth-page"><Guilloche x={.3} y={.55} size={1.25}/><div className="auth-brand guardian-public-brand">'],
  ],
};

/** The old sheets set labels at 7-11px; lift them to readable sizes and move navy to banknote green. */
const SIZE:Record<string,string>={"7":"11.5","8":"12","9":"12.5","10":"13","11":"13.5","12":"14","13":"14.5"};
/** Turns every blue in the old sheets into the banknote green family; greys, gold, red and purple stay. */
function ink(hex:string){
  const[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  const l=(hi+lo)/2,sat=d?d/(1-Math.abs(2*l-1)):0;
  if(b!==hi||sat<.14)return hex;
  const h=60*(4+(r-g)/d);if(h<184||h>232)return hex;
  const H=166,S=Math.min(sat,l<.4?.78:.5),L=l<.3?l*.82:l,k=(n:number)=>{const q=(n+H/30)%12;return Math.round(255*(L-S*Math.min(L,1-L)*Math.max(-1,Math.min(q-3,9-q,1)))).toString(16).padStart(2,"0")};
  return "#"+k(0)+k(8)+k(4);
}
function css(code:string){
  return code.replace(/font-size:\s*(\d+)(?:\.\d+)?px/g,(m,n)=>SIZE[n]?`font-size:${SIZE[n]}px`:m)
    .replace(/#[0-9a-f]{6}\b/gi,ink);
}
export default function themeV3():Plugin{
  return{name:"theme-v3",enforce:"pre",transform(code,id){
    if(!THEME_V3)return;
    const path=id.split("?")[0].replace(/\\/g,"/");
    if(/\/src\/[^/]+\.css$/.test(path)){
      let sheet=css(code);
      if(path.endsWith("/src/styles.css")){
        // The base sheet forbade wrapping in every table, so one long note stretched its table for thousands of pixels.
        const next=sheet.replace(/(th,td\{[^}]*?);white-space:nowrap\}/,"$1}td{min-width:84px}");
        if(next===sheet)throw new Error("theme-v3: table rule missing in styles.css");
        sheet=next;
      }
      return{code:sheet,map:null};
    }
    const key=Object.keys(EDITS).find(k=>path.endsWith("/"+k));if(!key)return;
    let out=code;
    for(const[a,b]of EDITS[key]){
      const next=typeof a==="string"?out.replace(a,typeof b==="string"?()=>b:b):out.replace(a,typeof b==="string"?()=>b:b as any);
      if(next===out)throw new Error(`theme-v3: anchor missing in ${key}: ${String(a).slice(0,90)}`);
      out=next;
    }
    if(key==="src/GuardianPortal.tsx"){
      const nav=out.match(/<nav className="guardian-tabs">.*?<\/nav>/s)?.[0],card=/(<section className="guardian-student-card">.*?<\/section>)/s;
      // Parents came for this first: the exam card sits right under the student's name, on every tab.
      const exam=out.match(/\{tab==="overview"&&isMishkatShoula&&(<FinalExamHomeCard .*?setTab\("final-exams"\)\}\/>)\}/s);
      if(!nav||!exam||!card.test(out))throw new Error("theme-v3: guardian tabs or exam card missing");
      out=out.replace(nav,"").replace(exam[0],"").replace(card,m=>m+`\n        {isMishkatShoula&&tab!=="final-exams"&&<div className="guardian-exam-first">${exam[1]}</div>}\n        `+nav+"<TabJump/>");
    }
    return{code:out,map:null};
  }};
}
