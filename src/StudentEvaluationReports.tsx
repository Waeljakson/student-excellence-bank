import { FormEvent, useEffect, useMemo, useState } from "react";
import { niceError, rpc } from "./client";
import "./student-evaluation-reports.css";

type Student = {
  id: string;
  student_no: string;
  name: string;
  grade_name: string;
  class_name: string;
};

type Rating = "EXCELLENT" | "VERY_GOOD" | "GOOD" | "WEAK";

type TeacherRequest = {
  response_id: string;
  report_id: string;
  report_no: string;
  report_status: string;
  requested_at: string;
  student_id: string;
  student_no: string;
  student_name: string;
  grade_name: string;
  class_name: string;
  subject_ar: string;
  academic_rating?: Rating | null;
  behavior_rating?: Rating | null;
  notes?: string | null;
  responded_at?: string | null;
  requested_by_name: string;
  message_ar: string;
};

type ReportRow = {
  id: string;
  report_no: string;
  status: string;
  requested_at: string;
  finalized_at?: string | null;
  student_id: string;
  student_no: string;
  student_name: string;
  grade_name: string;
  class_name: string;
  requested_by_name: string;
  vice_principal_opinion?: string | null;
  guidance_opinion?: string | null;
  teacher_count: number;
  responded_count: number;
  pending_count: number;
};

type NewStudentRow = {
  cohort_id: string;
  academic_year: string;
  student_id: string;
  student_no: string;
  student_name: string;
  grade_name: string;
  class_name: string;
  report_id?: string | null;
  report_no?: string | null;
  status: string;
  requested_at?: string | null;
  teacher_count: number;
  responded_count: number;
  pending_count: number;
  academic_rating?: Rating | null;
  behavior_rating?: Rating | null;
  notes_summary?: string | null;
};

type ReportResponse = {
  id: string;
  teacher_user_id: string;
  teacher_name: string;
  subject_ar: string;
  academic_rating?: Rating | null;
  behavior_rating?: Rating | null;
  notes?: string | null;
  responded_at?: string | null;
};

type ReportDetail = ReportRow & {
  vice_principal_by_name?: string | null;
  vice_principal_at?: string | null;
  guidance_by_name?: string | null;
  guidance_at?: string | null;
  responses: ReportResponse[];
};

type Draft = {
  academic: Rating | "";
  behavior: Rating | "";
  notes: string;
};

const ratings: Array<[Rating, string]> = [
  ["EXCELLENT", "ممتاز"],
  ["VERY_GOOD", "جيد جدًا"],
  ["GOOD", "جيد"],
  ["WEAK", "ضعيف"],
];

const ratingLabel = (value?: string | null) =>
  ratings.find(([key]) => key === value)?.[1] || "لم يقيّم";

const statusLabel = (value: string) =>
  ({
    PENDING: "بانتظار الردود",
    IN_PROGRESS: "قيد التقييم",
    READY: "اكتملت تقييمات المعلمين",
    COMPLETED: "مكتمل ومحفوظ",
  } as Record<string, string>)[value] || value;

const fmt = (value?: string | null) =>
  value
    ? new Date(value).toLocaleDateString("ar-SA", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

const esc = (value: unknown) =>
  String(value ?? "—").replace(/[&<>"']/g, (ch) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    } as Record<string, string>)[ch] || ch,
  );

const subjectLabel = (value: string) => {
  if (value === "E") return "لغة إنجليزية";
  if (value === "بدنية") return "التربية البدنية";
  if (value === "فنية") return "التربية الفنية";
  return value;
};

export default function StudentEvaluationReports({
  roles,
  students,
  schoolName="مدارس المشكاة الأهلية",
}: {
  roles: string[];
  students: Student[];
  schoolName?: string;
}) {
  const isTeacher = roles.includes("TEACHER");
  const canVice = roles.includes("VICE_PRINCIPAL") || roles.includes("SUPER_ADMIN");
  const canGuidance = roles.includes("GUIDANCE_COUNSELOR") || roles.includes("SUPER_ADMIN");
  const canAdmin = canVice || canGuidance;

  const [tab, setTab] = useState<"NEW" | "REQUESTS" | "REQUESTS_GENERAL" | "REPORTS" | "NEW_STUDENTS">(
    isTeacher && !canAdmin ? "REQUESTS" : canVice ? "NEW" : "REPORTS",
  );
  const [requests, setRequests] = useState<TeacherRequest[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [newStudents, setNewStudents] = useState<NewStudentRow[]>([]);
  const [newStudentId, setNewStudentId] = useState("");
  const [newQ, setNewQ] = useState("");
  const [newStudentStageFilter, setNewStudentStageFilter] = useState<"ALL"|"MIDDLE"|"SECONDARY">("ALL");
  const [detail, setDetail] = useState<ReportDetail | null>(null);
  const [editingResponseId, setEditingResponseId] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [q, setQ] = useState("");
  const [studentId, setStudentId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [viceOpinion, setViceOpinion] = useState("");
  const [guidanceOpinion, setGuidanceOpinion] = useState("");

  const filteredStudents = useMemo(() => {
    const term = q.trim();
    return students
      .filter(
        (s) =>
          !term ||
          `${s.name} ${s.student_no} ${s.grade_name} ${s.class_name}`.includes(term),
      )
      .slice(0, 150);
  }, [students, q]);

  const newFilteredStudents = useMemo(() => {
    const term = newQ.trim();
    return students
      .filter((s) => !term || `${s.name} ${s.student_no} ${s.grade_name} ${s.class_name}`.includes(term))
      .slice(0, 150);
  }, [students, newQ]);

  const newStudentRequests = requests.filter((r) => r.report_no?.startsWith("EV-NEW-"));
  const generalRequests = requests.filter((r) => !r.report_no?.startsWith("EV-NEW-"));
  const pendingRequests = newStudentRequests.filter((r) => !r.responded_at);
  const completedRequests = newStudentRequests.filter((r) => !!r.responded_at);
  const pendingGeneralRequests = generalRequests.filter((r) => !r.responded_at);
  const completedGeneralRequests = generalRequests.filter((r) => !!r.responded_at);
  const newStudentReports = reports.filter((r) => r.report_no?.startsWith("EV-NEW-"));
  const generalReports = reports.filter((r) => !r.report_no?.startsWith("EV-NEW-"));
  const filteredNewStudents = newStudents.filter((row) => {
    if (newStudentStageFilter === "MIDDLE") return row.grade_name.includes("المتوسط");
    if (newStudentStageFilter === "SECONDARY") return row.grade_name.includes("الثانوي");
    return true;
  });
  const newStudentStageLabel =
    newStudentStageFilter === "MIDDLE" ? "المرحلة المتوسطة" :
    newStudentStageFilter === "SECONDARY" ? "المرحلة الثانوية" : "جميع المراحل";

  async function loadRequests() {
    if (!isTeacher) return;
    try {
      const data = await rpc<TeacherRequest[]>("api_my_student_evaluation_requests", {
        p_status: "ALL",
      });
      const list = Array.isArray(data) ? data : [];
      setRequests(list);
      setDrafts(
        Object.fromEntries(
          list.map((r) => [
            r.response_id,
            {
              academic: r.academic_rating || "",
              behavior: r.behavior_rating || "",
              notes: r.notes || "",
            },
          ]),
        ),
      );
    } catch (error) {
      setMsg(niceError(error));
    }
  }

  async function loadReports() {
    if (!canAdmin) return;
    try {
      const data = await rpc<ReportRow[]>("api_student_evaluation_reports", {
        p_status: "ALL",
      });
      setReports(Array.isArray(data) ? data : []);
    } catch (error) {
      setMsg(niceError(error));
    }
  }

  async function loadNewStudents() {
    if (!canAdmin) return;
    try {
      const data = await rpc<NewStudentRow[]>("api_new_student_evaluation_report", {
        p_academic_year: "1448",
      });
      setNewStudents(Array.isArray(data) ? data : []);
    } catch (error) {
      setMsg(niceError(error));
    }
  }


  useEffect(() => {
    void loadRequests();
    void loadReports();
    void loadNewStudents();
  }, []);

  async function createReport(event: FormEvent) {
    event.preventDefault();
    if (!studentId) return;
    setBusy("create");
    setMsg("");
    try {
      const result = await rpc<{ report_no: string; teacher_count: number }>(
        "api_create_student_evaluation_report",
        { p_student_id: studentId },
      );
      setMsg(
        `تم إنشاء التقرير ${result.report_no} وإرسال طلب التقييم إلى ${result.teacher_count} معلم/معلمين ملحقين بفصل الطالب.`,
      );
      setStudentId("");
      setQ("");
      await loadReports();
      setTab("REPORTS");
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  async function addNewStudentOnly() {
    if (!newStudentId) return;
    setBusy("add-new-student");
    setMsg("");
    try {
      await rpc("api_add_new_student_to_cohort", {
        p_student_id: newStudentId,
        p_academic_year: "1448",
      });
      setMsg("تمت إضافة الطالب إلى قائمة الطلاب الجدد. يمكنك إرسال طلب التقييم له في أي وقت.");
      setNewStudentId("");
      setNewQ("");
      await loadNewStudents();
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  async function sendExistingNewStudentEvaluation(row: NewStudentRow) {
    setBusy(`send-new:${row.student_id}`);
    setMsg("");
    try {
      const result = await rpc<{ report_no: string; teacher_count: number }>(
        "api_create_new_student_evaluation_report",
        { p_student_id: row.student_id, p_academic_year: row.academic_year || "1448" },
      );
      setMsg(`تم إرسال طلب تقييم الطالب ${row.student_name} إلى ${result.teacher_count} معلم/معلمين.`);
      await Promise.all([loadNewStudents(), loadReports()]);
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  async function createNewStudentReport(event: FormEvent) {
    event.preventDefault();
    if (!newStudentId) return;
    setBusy("create-new-student");
    setMsg("");
    try {
      const result = await rpc<{ report_no: string; teacher_count: number }>(
        "api_create_new_student_evaluation_report",
        { p_student_id: newStudentId, p_academic_year: "1448" },
      );
      setMsg(`تم إضافة الطالب إلى تقرير الطلاب الجدد وإنشاء ${result.report_no} وإرسال طلب التقييم إلى ${result.teacher_count} معلم/معلمين.`);
      setNewStudentId("");
      setNewQ("");
      await Promise.all([loadNewStudents(), loadReports()]);
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  function printNewStudentsReport() {
    const win = window.open("", "_blank", "width=1200,height=850");
    if (!win) {
      window.alert("اسمح بالنوافذ المنبثقة ثم أعد المحاولة.");
      return;
    }
    const rows = filteredNewStudents.map((r, index) => `<tr>
      <td>${index + 1}</td>
      <td><b>${esc(r.student_name)}</b><br><small>${esc(r.student_no)}</small></td>
      <td>${esc(r.grade_name)}</td>
      <td>${esc(r.class_name)}</td>
      <td>${esc(ratingLabel(r.academic_rating))}</td>
      <td>${esc(ratingLabel(r.behavior_rating))}</td>
      <td>${r.responded_count}/${r.teacher_count}</td>
      <td>${esc(r.notes_summary || "—")}</td>
    </tr>`).join("");
    win.document.open();
    win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير الطلاب الجدد</title><style>
      @page{size:A4 landscape;margin:10mm}body{font-family:Cairo,Tahoma,Arial,sans-serif;color:#111;direction:rtl}h1{text-align:center;color:#0b3a65;margin-bottom:4px}.sub{text-align:center;margin-bottom:16px;font-weight:700}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #777;padding:7px;text-align:right;vertical-align:top}th{background:#eaf2e1;color:#173b2d}.notes{margin-top:14px;border:1px solid #777;min-height:80px;padding:10px}.screen{text-align:left;margin:12px 0}@media print{.screen{display:none}}</style></head><body>
      <h1>تقرير عن الطلاب المستجدين للعام الدراسي 1448هـ</h1><div class="sub">${esc(schoolName)} — ${esc(newStudentStageLabel)} — الحالة السلوكية والتحصيلية</div>
      <table><thead><tr><th>م</th><th>اسم الطالب</th><th>الصف</th><th>الفصل</th><th>تحصيليًا</th><th>سلوكيًا</th><th>ردود المعلمين</th><th>ملاحظات</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="notes"><b>مرئيات وتوصيات المتابعة</b><br><br></div>
      <div class="screen"><button onclick="window.print()">طباعة التقرير</button></div>
      </body></html>`);
    win.document.close();
  }

  async function printNewStudentsDetailedEvaluations() {
    const win = window.open("", "_blank", "width=1200,height=900");
    if (!win) {
      window.alert("اسمح بالنوافذ المنبثقة ثم أعد المحاولة.");
      return;
    }

    win.document.open();
    win.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>جاري إعداد التقرير</title></head><body style="font-family:Cairo,Tahoma,Arial,sans-serif;direction:rtl;padding:30px"><h3>جارٍ إعداد تقرير تقييمات الطلاب الجدد...</h3></body></html>`);
    win.document.close();

    try {
      const targets = filteredNewStudents.filter((row) => !!row.report_id);
      const details = await Promise.all(
        targets.map((row) => rpc<ReportDetail>("api_student_evaluation_report", { p_report_id: row.report_id! })),
      );

      const excluded = /(شريعة|اسلاميات|إسلاميات|أصول دين|تربية بدنية|بدنية|مهارات رقمية|ملاحظة إضافية|اجتماعيات)/i;
      const studentBlocks = details.map((report, index) => {
        const validResponses = report.responses.filter((response) => !excluded.test(response.subject_ar || ""));
        const rows = validResponses.map((response) => `<tr>
          <td>${esc(subjectLabel(response.subject_ar))}</td>
          <td>${esc(response.teacher_name)}</td>
          <td>${esc(ratingLabel(response.academic_rating))}</td>
          <td>${esc(ratingLabel(response.behavior_rating))}</td>
          <td>${esc(response.notes || "—")}</td>
          <td>${response.responded_at ? "تم التقييم" : "بانتظار الرد"}</td>
        </tr>`).join("");

        return `<section class="student-report">
          <div class="student-title">
            <h2>تقرير تقييم الطالب الجديد</h2>
            <div class="student-index">الطالب ${index + 1} من ${details.length}</div>
          </div>
          <div class="student-head">
            <div><span>م</span><b>${index + 1}</b></div>
            <div><span>الطالب</span><b>${esc(report.student_name)}</b><small>${esc(report.student_no)}</small></div>
            <div><span>الصف / الفصل</span><b>${esc(report.grade_name)} / ${esc(report.class_name)}</b></div>
            <div><span>حالة التقرير</span><b>${esc(statusLabel(report.status))}</b></div>
          </div>
          <table>
            <thead><tr><th>المادة</th><th>المعلم</th><th>تحصيليًا</th><th>سلوكيًا</th><th>الملاحظات</th><th>الحالة</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="6">لا توجد تقييمات متاحة لهذا الطالب.</td></tr>'}</tbody>
          </table>
          <div class="followup-box"><b>مرئيات وتوصيات المتابعة</b><div class="followup-space"></div></div>
          <div class="signatures">
            <div>الموجه الطلابي<br><br>............................</div>
            <div>وكيل المدرسة<br><br>............................</div>
          </div>
        </section>`;
      }).join("");

      win.document.open();
      win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>تقييمات الطلاب الجدد - ${esc(newStudentStageLabel)}</title>
<style>
@page{size:A4 landscape;margin:9mm}
*{box-sizing:border-box}
body{font-family:Cairo,Tahoma,Arial,sans-serif;color:#17212b;direction:rtl;margin:0;background:#fff}
.report-header{text-align:center;margin-bottom:16px}
.report-header h1{margin:0;color:#0b3a65;font-size:22px}
.report-header p{margin:5px 0 0;font-size:12px;font-weight:700}
.student-report{margin:0;page-break-after:always;break-after:page;page-break-inside:avoid;min-height:175mm;padding:2mm 0}
.student-report:last-child{page-break-after:auto;break-after:auto}
.student-title{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px;border-bottom:2px solid #0b3a65;padding-bottom:6px}
.student-title h2{margin:0;color:#0b3a65;font-size:16px}
.student-index{font-size:10px;font-weight:700;color:#526776}
.student-head{display:grid;grid-template-columns:60px 2fr 1fr 1fr;border:1px solid #9aa8b2;border-bottom:0;background:#f5f8fa}
.student-head>div{padding:8px;border-left:1px solid #c2ccd3}
.student-head>div:last-child{border-left:0}
.student-head span,.student-head small{display:block;font-size:9px;color:#697b88}
.student-head b{display:block;margin-top:2px;font-size:11px}
table{width:100%;border-collapse:collapse;font-size:9px}
th,td{border:1px solid #aab5bc;padding:6px;text-align:right;vertical-align:top}
th{background:#eaf2e1;color:#173b2d}
.followup-box{margin-top:12px;border:1px solid #aab5bc;padding:8px;font-size:10px}
.followup-space{height:34px}
.signatures{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:18px;text-align:center;font-size:10px;font-weight:700}
.print-actions{margin:12px 0;text-align:left}
.print-actions button{padding:8px 14px;font-family:inherit;font-weight:700}
@media print{.print-actions{display:none}.student-report{page-break-after:always;break-after:page;page-break-inside:avoid}.student-report:last-child{page-break-after:auto;break-after:auto}}
</style>
</head>
<body>
<div class="report-header">
  <h1>تقرير تقييمات الطلاب الجدد</h1>
  <p>${esc(schoolName)} — العام الدراسي 1448هـ — ${esc(newStudentStageLabel)}</p>
  <p>عدد الطلاب: ${targets.length}</p>
</div>
${studentBlocks}
<div class="print-actions"><button onclick="window.print()">طباعة التقرير</button></div>
</body></html>`);
      win.document.close();
    } catch (error) {
      win.document.open();
      win.document.write(`<html lang="ar" dir="rtl"><body style="font-family:Cairo,Tahoma,Arial,sans-serif;padding:30px"><h3>تعذر إعداد التقرير التفصيلي.</h3><p>${esc(niceError(error))}</p></body></html>`);
      win.document.close();
    }
  }

  async function submitRequest(request: TeacherRequest) {
    const draft = drafts[request.response_id];
    if (!draft?.academic || !draft?.behavior) {
      setMsg("اختر التقييم التحصيلي والسلوكي أولًا.");
      return;
    }
    setBusy(request.response_id);
    setMsg("");
    try {
      await rpc("api_submit_student_evaluation", {
        p_response_id: request.response_id,
        p_academic_rating: draft.academic,
        p_behavior_rating: draft.behavior,
        p_notes: draft.notes || null,
      });
      setMsg(`تم حفظ تقييم الطالب ${request.student_name}.`);
      setEditingResponseId("");
      await loadRequests();
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  async function openReport(id: string) {
    setBusy(`open:${id}`);
    setMsg("");
    try {
      const report = await rpc<ReportDetail>("api_student_evaluation_report", {
        p_report_id: id,
      });
      setDetail(report);
      setViceOpinion(report.vice_principal_opinion || "");
      setGuidanceOpinion(report.guidance_opinion || "");
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  async function saveOpinion(kind: "VICE_PRINCIPAL" | "GUIDANCE_COUNSELOR") {
    if (!detail) return;
    const value = kind === "VICE_PRINCIPAL" ? viceOpinion : guidanceOpinion;
    if (!value.trim()) {
      setMsg("اكتب الرأي قبل الحفظ.");
      return;
    }
    setBusy(`opinion:${kind}`);
    setMsg("");
    try {
      await rpc("api_set_student_evaluation_opinion", {
        p_report_id: detail.id,
        p_kind: kind,
        p_opinion: value,
      });
      setMsg("تم حفظ الرأي في التقرير.");
      await openReport(detail.id);
      await loadReports();
    } catch (error) {
      setMsg(niceError(error));
    } finally {
      setBusy("");
    }
  }

  function printReport(report: ReportDetail) {
    const win = window.open("", "_blank", "width=1150,height=850");
    if (!win) {
      window.alert("اسمح بالنوافذ المنبثقة ثم أعد المحاولة.");
      return;
    }

    const rows = report.responses
      .map(
        (r) => `<tr>
          <td>${esc(subjectLabel(r.subject_ar))}</td>
          <td>${esc(ratingLabel(r.academic_rating))}</td>
          <td>${esc(ratingLabel(r.behavior_rating))}</td>
          <td>${esc(r.notes || "—")}</td>
          <td>${esc(r.teacher_name)}</td>
        </tr>`,
      )
      .join("");

    win.document.open();
    win.document.write(`<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${esc(report.report_no)}</title>
<style>
@page{size:A4 landscape;margin:12mm}
*{box-sizing:border-box}
body{font-family:Cairo,Tahoma,Arial,sans-serif;margin:0;color:#111;direction:rtl}
h1{text-align:center;font-size:24px;margin:0 0 4px;color:#0b3a65}
.school{text-align:center;font-weight:700;margin-bottom:14px}
.info{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;border:1px solid #777;margin-bottom:12px}
.info div{padding:8px;border-left:1px solid #999}.info div:last-child{border-left:0}
.label{font-size:10px;color:#666;display:block}.value{font-weight:800;margin-top:3px}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:11px}
th,td{border:1px solid #777;padding:8px;text-align:right;vertical-align:top}
th{background:#eef3f7;color:#0b3a65;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.opinions{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}
.op{border:1px solid #777;min-height:95px;padding:10px}.op b{display:block;color:#0b3a65;margin-bottom:8px}
.meta{font-size:9px;color:#666;margin-top:12px}.screen{margin:12px 0;text-align:left}.screen button{padding:8px 18px;font-family:inherit}
@media print{.screen{display:none}}
</style>
</head>
<body>
<h1>تقرير عن المستوى السلوكي والتحصيلي</h1>
<div class="school">${esc(schoolName)}</div>
<div class="info">
  <div><span class="label">الطالب</span><div class="value">${esc(report.student_name)} — ${esc(report.student_no)}</div></div>
  <div><span class="label">الصف</span><div class="value">${esc(report.grade_name)}</div></div>
  <div><span class="label">الفصل</span><div class="value">${esc(report.class_name)}</div></div>
  <div><span class="label">رقم التقرير / التاريخ</span><div class="value">${esc(report.report_no)}<br>${esc(fmt(report.requested_at))}</div></div>
</div>
<table><thead><tr><th>المادة</th><th>تحصيليًا</th><th>سلوكيًا</th><th>ملاحظات</th><th>اسم المعلم</th></tr></thead><tbody>${rows}</tbody></table>
<div class="opinions">
  <div class="op"><b>رأي الموجه الطلابي:</b>${esc(report.guidance_opinion || "—")}</div>
  <div class="op"><b>رأي وكيل المدرسة:</b>${esc(report.vice_principal_opinion || "—")}</div>
</div>
<div class="meta">حالة التقرير: ${esc(statusLabel(report.status))} — تم حفظ التقرير إلكترونيًا في نظام بنك التميز الطلابي.</div>
<div class="screen"><button onclick="window.print()">طباعة التقرير</button></div>
</body>
</html>`);
    win.document.close();
  }

  return (
    <>
      <header className="topbar">
        <div>
          <h1>تقارير المستوى السلوكي والتحصيلي</h1>
          <p>طلب تقييم المعلمين وتجميعه في تقرير إلكتروني محفوظ وقابل للطباعة</p>
        </div>
      </header>

      <main className="content evaluation-page">
        <section className="evaluation-tabs">
          {canVice && (
            <button className={tab === "NEW" ? "active" : ""} onClick={() => setTab("NEW")}>
              طلب تقرير جديد
            </button>
          )}
          {isTeacher && (
            <button className={tab === "REQUESTS_GENERAL" ? "active" : ""} onClick={() => setTab("REQUESTS_GENERAL")}>
              طلبات التقييم {pendingGeneralRequests.length > 0 && <span>{pendingGeneralRequests.length}</span>}
            </button>
          )}
          {isTeacher && (
            <button className={tab === "REQUESTS" ? "active" : ""} onClick={() => setTab("REQUESTS")}>
              تقرير الطلاب الجدد {pendingRequests.length > 0 && <span>{pendingRequests.length}</span>}
            </button>
          )}
          {canAdmin && (
            <button className={tab === "REPORTS" ? "active" : ""} onClick={() => setTab("REPORTS")}>
              تقارير تقييم الطلاب
            </button>
          )}
          {canAdmin && (
            <button className={tab === "NEW_STUDENTS" ? "active" : ""} onClick={() => { setTab("NEW_STUDENTS"); void loadNewStudents(); }}>
              تقرير الطلاب الجدد
            </button>
          )}
        </section>

        {msg && <div className="notice">{msg}</div>}

        {tab === "NEW" && canVice && (
          <form className="panel evaluation-new" onSubmit={createReport}>
            <div className="panel-title">
              <div>
                <h3>إرسال طلب تقييم طالب</h3>
                <p>سيصل الطلب تلقائيًا إلى جميع المعلمين الملحقين بفصل الطالب ولديهم حساب مفعل.</p>
              </div>
            </div>
            <div className="evaluation-select-grid">
              <label>
                بحث عن الطالب
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="الاسم أو رقم الطالب أو الصف" />
              </label>
              <label>
                الطالب
                <select required value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                  <option value="">اختر الطالب</option>
                  {filteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.grade_name} / فصل {s.class_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="evaluation-message-preview">
              <b>نص الطلب للمعلم</b>
              <p>برجاء التكرم بتقييم الطالب [اسم الطالب] فصل [الفصل] سلوكيًا وتحصيليًا وفق البنود المحددة في نموذج التقييم.</p>
            </div>
            <button className="btn primary" disabled={busy === "create"}>
              {busy === "create" ? "جارٍ إرسال الطلبات..." : "إرسال طلب التقييم"}
            </button>
          </form>
        )}

        {tab === "NEW_STUDENTS" && canAdmin && (
          <section className="new-students-evaluation">
            <form className="panel evaluation-new new-student-request" onSubmit={createNewStudentReport}>
              <div className="panel-title">
                <div>
                  <h3>إضافة طالب جديد وإرسال طلب التقييم</h3>
                  <p>عند الإرسال يُضاف الطالب تلقائيًا إلى تقرير الطلاب الجدد، وتدخل ردود المعلمين في التقرير فور حفظها.</p>
                </div>
              </div>
              <div className="evaluation-select-grid">
                <label>
                  بحث عن الطالب
                  <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="الاسم أو رقم الطالب أو الصف" />
                </label>
                <label>
                  الطالب
                  <select required value={newStudentId} onChange={(e) => setNewStudentId(e.target.value)}>
                    <option value="">اختر الطالب الجديد</option>
                    {newFilteredStudents.map((student) => (
                      <option key={student.id} value={student.id}>{student.name} — {student.grade_name} / فصل {student.class_name}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="new-student-actions">
                <button type="button" className="btn ghost" onClick={addNewStudentOnly} disabled={!newStudentId || busy === "add-new-student"}>
                  {busy === "add-new-student" ? "جارٍ الإضافة..." : "إضافة للقائمة فقط"}
                </button>
                <button className="btn primary" disabled={busy === "create-new-student"}>
                  {busy === "create-new-student" ? "جارٍ إنشاء الطلب..." : "إضافة وإرسال طلب التقييم"}
                </button>
              </div>
            </form>

            <section className="panel new-student-summary">
              <div className="panel-title">
                <div><h3>التقرير الموحد للطلاب الجدد</h3><p>العام الدراسي 1448هـ — يتحدث تلقائيًا من تقييمات المعلمين.</p></div>
                <div className="new-student-print-actions">
                  <button type="button" className="btn ghost" onClick={printNewStudentsReport}>طباعة التقرير الموحد</button>
                  <button type="button" className="btn primary" onClick={printNewStudentsDetailedEvaluations}>طباعة التقييمات التفصيلية</button>
                </div>
              </div>
              <div className="new-student-stage-filter" role="group" aria-label="تصفية المرحلة">
                <button type="button" className={newStudentStageFilter==="ALL"?"active":""} onClick={()=>setNewStudentStageFilter("ALL")}>الكل</button>
                <button type="button" className={newStudentStageFilter==="MIDDLE"?"active":""} onClick={()=>setNewStudentStageFilter("MIDDLE")}>المتوسطة</button>
                <button type="button" className={newStudentStageFilter==="SECONDARY"?"active":""} onClick={()=>setNewStudentStageFilter("SECONDARY")}>الثانوية</button>
              </div>
              <div className="new-student-kpis">
                <div><small>إجمالي الطلاب</small><strong>{filteredNewStudents.length}</strong></div>
                <div><small>اكتمل تقييمهم</small><strong>{filteredNewStudents.filter(r => r.status === "READY" || r.status === "COMPLETED").length}</strong></div>
                <div><small>قيد التقييم</small><strong>{filteredNewStudents.filter(r => r.status === "PENDING" || r.status === "IN_PROGRESS").length}</strong></div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>الطالب</th><th>الصف / الفصل</th><th>تحصيليًا</th><th>سلوكيًا</th><th>ردود المعلمين</th><th>الحالة</th><th>ملاحظات</th><th></th></tr></thead>
                  <tbody>
                    {filteredNewStudents.map((row) => (
                      <tr key={row.cohort_id}>
                        <td><b>{row.student_name}</b><br/><small>{row.student_no}</small></td>
                        <td>{row.grade_name} / {row.class_name}</td>
                        <td><span className="new-student-rating">{ratingLabel(row.academic_rating)}</span></td>
                        <td><span className="new-student-rating">{ratingLabel(row.behavior_rating)}</span></td>
                        <td>{row.responded_count} / {row.teacher_count}</td>
                        <td>{statusLabel(row.status)}</td>
                        <td className="new-student-notes">{row.notes_summary || "—"}</td>
                        <td>
                          {row.report_id
                            ? <button type="button" className="mini-btn" onClick={() => openReport(row.report_id!)}>التفاصيل</button>
                            : <button type="button" className="mini-btn" disabled={busy === `send-new:${row.student_id}`} onClick={() => sendExistingNewStudentEvaluation(row)}>
                                {busy === `send-new:${row.student_id}` ? "جارٍ الإرسال..." : "إرسال طلب التقييم"}
                              </button>}
                        </td>
                      </tr>
                    ))}
                    {!filteredNewStudents.length && <tr><td colSpan={8} className="empty">لا يوجد طلاب في المرحلة المحددة.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        )}

        {tab === "REQUESTS_GENERAL" && isTeacher && (
          <section className="evaluation-request-list">
            <div className="evaluation-section-title">
              <h3>طلبات تقييم الطلاب</h3>
              <span>{pendingGeneralRequests.length}</span>
            </div>
            {pendingGeneralRequests.length ? (
              pendingGeneralRequests.map((request) => {
                const draft = drafts[request.response_id] || { academic: "", behavior: "", notes: "" };
                return (
                  <article className="panel evaluation-request" key={request.response_id}>
                    <div className="evaluation-request-head">
                      <div><b>{request.student_name}</b><span>{request.grade_name} / فصل {request.class_name} — {subjectLabel(request.subject_ar)}</span></div>
                      <small>{fmt(request.requested_at)}</small>
                    </div>
                    <div className="evaluation-request-message">{request.message_ar}</div>
                    <div className="evaluation-rating-grid">
                      <label>التقييم التحصيلي
                        <select value={draft.academic} onChange={(e)=>setDrafts((prev)=>({...prev,[request.response_id]:{...draft,academic:e.target.value as Rating|""}}))}>
                          <option value="">اختر</option>{ratings.map(([value,label])=><option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                      <label>التقييم السلوكي
                        <select value={draft.behavior} onChange={(e)=>setDrafts((prev)=>({...prev,[request.response_id]:{...draft,behavior:e.target.value as Rating|""}}))}>
                          <option value="">اختر</option>{ratings.map(([value,label])=><option key={value} value={value}>{label}</option>)}
                        </select>
                      </label>
                    </div>
                    <label>ملاحظات
                      <textarea rows={3} value={draft.notes} onChange={(e)=>setDrafts((prev)=>({...prev,[request.response_id]:{...draft,notes:e.target.value}}))}/>
                    </label>
                    <button className="btn primary" onClick={()=>submitRequest(request)} disabled={busy===request.response_id}>
                      {busy===request.response_id?"جارٍ الحفظ...":"حفظ التقييم"}
                    </button>
                  </article>
                );
              })
            ) : <div className="panel empty">لا توجد طلبات تقييم عادية معلقة عليك.</div>}
            {completedGeneralRequests.length>0 && (
              <>
                <div className="evaluation-section-title done"><h3>تقييمات أرسلتها سابقًا</h3><span>{completedGeneralRequests.length}</span></div>
                <div className="panel table-wrap">
                  <table className="evaluation-history">
                    <thead><tr><th>الطالب</th><th>الفصل</th><th>المادة</th><th>تحصيليًا</th><th>سلوكيًا</th><th>تاريخ الرد</th></tr></thead>
                    <tbody>{completedGeneralRequests.map((request)=>(
                      <tr key={request.response_id}><td>{request.student_name}</td><td>{request.grade_name} / {request.class_name}</td><td>{subjectLabel(request.subject_ar)}</td><td>{ratingLabel(request.academic_rating)}</td><td>{ratingLabel(request.behavior_rating)}</td><td>{fmt(request.responded_at)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {tab === "REQUESTS" && isTeacher && (
          <section className="evaluation-request-list">
            <div className="evaluation-section-title">
              <h3>تقرير الطلاب الجدد — تقييمات تحتاج ردك</h3>
              <span>{pendingRequests.length}</span>
            </div>

            {pendingRequests.length ? (
              pendingRequests.map((request) => {
                const draft = drafts[request.response_id] || { academic: "", behavior: "", notes: "" };
                return (
                  <article className="panel evaluation-request" key={request.response_id}>
                    <div className="evaluation-request-head">
                      <div>
                        <b>{request.student_name}</b>
                        <span>
                          {request.grade_name} / فصل {request.class_name} — {subjectLabel(request.subject_ar)}
                        </span>
                      </div>
                      <small>{fmt(request.requested_at)}</small>
                    </div>
                    <div className="evaluation-request-message">{request.message_ar}</div>
                    <div className="evaluation-rating-grid">
                      <label>
                        التقييم التحصيلي
                        <select
                          value={draft.academic}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [request.response_id]: {
                                ...draft,
                                academic: e.target.value as Rating | "",
                              },
                            }))
                          }
                        >
                          <option value="">اختر</option>
                          {ratings.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        التقييم السلوكي
                        <select
                          value={draft.behavior}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [request.response_id]: {
                                ...draft,
                                behavior: e.target.value as Rating | "",
                              },
                            }))
                          }
                        >
                          <option value="">اختر</option>
                          {ratings.map(([value, label]) => (
                            <option key={value} value={value}>{label}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label>
                      ملاحظات
                      <textarea
                        rows={3}
                        value={draft.notes}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [request.response_id]: { ...draft, notes: e.target.value },
                          }))
                        }
                        placeholder="ملاحظات المعلم عن الطالب — اختياري"
                      />
                    </label>
                    <button
                      className="btn primary"
                      onClick={() => submitRequest(request)}
                      disabled={busy === request.response_id}
                    >
                      {busy === request.response_id ? "جارٍ الحفظ..." : "حفظ التقييم"}
                    </button>
                  </article>
                );
              })
            ) : (
              <div className="panel empty">لا توجد طلبات تقييم معلقة عليك.</div>
            )}

            {completedRequests.length > 0 && (
              <>
                <div className="evaluation-section-title done">
                  <h3>تقييمات الطلاب الجدد التي أرسلتها سابقًا</h3>
                  <span>{completedRequests.length}</span>
                </div>
                <div className="panel table-wrap">
                  <table className="evaluation-history">
                    <thead>
                      <tr><th>الطالب</th><th>الفصل</th><th>المادة</th><th>تحصيليًا</th><th>سلوكيًا</th><th>تاريخ الرد</th><th></th></tr>
                    </thead>
                    <tbody>
                      {completedRequests.map((request) => {
                        const draft = drafts[request.response_id] || {
                          academic: request.academic_rating || "",
                          behavior: request.behavior_rating || "",
                          notes: request.notes || "",
                        };
                        const editing = editingResponseId === request.response_id;
                        return (
                          <>
                            <tr key={request.response_id}>
                              <td>{request.student_name}</td>
                              <td>{request.grade_name} / {request.class_name}</td>
                              <td>{subjectLabel(request.subject_ar)}</td>
                              <td>{ratingLabel(request.academic_rating)}</td>
                              <td>{ratingLabel(request.behavior_rating)}</td>
                              <td>{fmt(request.responded_at)}</td>
                              <td>
                                {request.report_status !== "COMPLETED" ? (
                                  <button
                                    type="button"
                                    className="mini-btn"
                                    onClick={() => setEditingResponseId(editing ? "" : request.response_id)}
                                  >
                                    {editing ? "إلغاء" : "تعديل التقييم"}
                                  </button>
                                ) : (
                                  <small>مغلق نهائيًا</small>
                                )}
                              </td>
                            </tr>
                            {editing && (
                              <tr key={`${request.response_id}:edit`} className="evaluation-edit-row">
                                <td colSpan={7}>
                                  <div className="evaluation-edit-box">
                                    <div className="evaluation-rating-grid">
                                      <label>
                                        التقييم التحصيلي
                                        <select
                                          value={draft.academic}
                                          onChange={(e) =>
                                            setDrafts((prev) => ({
                                              ...prev,
                                              [request.response_id]: {
                                                ...draft,
                                                academic: e.target.value as Rating | "",
                                              },
                                            }))
                                          }
                                        >
                                          <option value="">اختر</option>
                                          {ratings.map(([value, label]) => (
                                            <option key={value} value={value}>{label}</option>
                                          ))}
                                        </select>
                                      </label>
                                      <label>
                                        التقييم السلوكي
                                        <select
                                          value={draft.behavior}
                                          onChange={(e) =>
                                            setDrafts((prev) => ({
                                              ...prev,
                                              [request.response_id]: {
                                                ...draft,
                                                behavior: e.target.value as Rating | "",
                                              },
                                            }))
                                          }
                                        >
                                          <option value="">اختر</option>
                                          {ratings.map(([value, label]) => (
                                            <option key={value} value={value}>{label}</option>
                                          ))}
                                        </select>
                                      </label>
                                    </div>
                                    <label>
                                      ملاحظات المعلم
                                      <textarea
                                        rows={3}
                                        value={draft.notes}
                                        onChange={(e) =>
                                          setDrafts((prev) => ({
                                            ...prev,
                                            [request.response_id]: { ...draft, notes: e.target.value },
                                          }))
                                        }
                                        placeholder="عدّل الملاحظة عند الحاجة"
                                      />
                                    </label>
                                    <div className="evaluation-edit-actions">
                                      <button
                                        type="button"
                                        className="btn primary"
                                        disabled={busy === request.response_id}
                                        onClick={() => submitRequest(request)}
                                      >
                                        {busy === request.response_id ? "جارٍ حفظ التعديل..." : "حفظ التعديل"}
                                      </button>
                                      <button type="button" className="btn ghost" onClick={() => setEditingResponseId("")}>
                                        إلغاء
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        )}

        {tab === "REPORTS" && canAdmin && (
          <section className="panel">
            <div className="panel-title">
              <div>
                <h3>جدول التقارير المحفوظة</h3>
                <p>يعرض هذا الجدول تقارير التقييم العادية للطلاب، منفصلة عن تقرير الطلاب الجدد.</p>
              </div>
              <span className="counter">{generalReports.length}</span>
            </div>
            {generalReports.length ? (
              <div className="table-wrap">
                <table className="evaluation-reports-table">
                  <thead>
                    <tr><th>رقم التقرير</th><th>الطالب</th><th>الفصل</th><th>التقييمات</th><th>الحالة</th><th>التاريخ</th><th></th></tr>
                  </thead>
                  <tbody>
                    {generalReports.map((report) => (
                      <tr key={report.id}>
                        <td><b>{report.report_no}</b></td>
                        <td>{report.student_name}<small>{report.student_no}</small></td>
                        <td>{report.grade_name} / {report.class_name}</td>
                        <td>
                          {report.responded_count} من {report.teacher_count}
                          {report.pending_count > 0 && <small>{report.pending_count} لم يردوا بعد</small>}
                        </td>
                        <td><span className={`evaluation-status ${report.status.toLowerCase()}`}>{statusLabel(report.status)}</span></td>
                        <td>{fmt(report.requested_at)}</td>
                        <td>
                          <button
                            className="btn ghost compact"
                            disabled={busy === `open:${report.id}`}
                            onClick={() => openReport(report.id)}
                          >
                            فتح التقرير
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty">لا توجد تقارير حتى الآن.</div>
            )}
          </section>
        )}

        {detail && canAdmin && (
          <div className="evaluation-modal-backdrop" onClick={() => setDetail(null)}>
            <section className="evaluation-modal panel" onClick={(e) => e.stopPropagation()}>
              <div className="evaluation-modal-head">
                <div>
                  <h2>تقرير المستوى السلوكي والتحصيلي</h2>
                  <p>{detail.student_name} — {detail.grade_name} / فصل {detail.class_name} — {detail.report_no}</p>
                </div>
                <button className="btn ghost" onClick={() => setDetail(null)}>إغلاق</button>
              </div>

              <div className="evaluation-progress">
                <b>استجابة المعلمين</b>
                <span>{detail.responses.filter((x) => x.responded_at).length} من {detail.responses.length}</span>
              </div>

              <div className="table-wrap">
                <table className="evaluation-detail-table">
                  <thead>
                    <tr><th>المادة</th><th>اسم المعلم</th><th>تحصيليًا</th><th>سلوكيًا</th><th>ملاحظات</th><th>الحالة</th></tr>
                  </thead>
                  <tbody>
                    {detail.responses.map((response) => (
                      <tr key={response.id}>
                        <td>{subjectLabel(response.subject_ar)}</td>
                        <td>{response.teacher_name}</td>
                        <td>{ratingLabel(response.academic_rating)}</td>
                        <td>{ratingLabel(response.behavior_rating)}</td>
                        <td>{response.notes || "—"}</td>
                        <td>{response.responded_at ? "تم الرد" : "بانتظار المعلم"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="evaluation-opinions">
                {canGuidance && (
                  <div>
                    <label>
                      رأي الموجه الطلابي
                      <textarea rows={4} value={guidanceOpinion} onChange={(e) => setGuidanceOpinion(e.target.value)} placeholder="اكتب رأي الموجه الطلابي" />
                    </label>
                    <button className="btn primary" disabled={busy === "opinion:GUIDANCE_COUNSELOR"} onClick={() => saveOpinion("GUIDANCE_COUNSELOR")}>
                      حفظ رأي الموجه
                    </button>
                  </div>
                )}
                {canVice && (
                  <div>
                    <label>
                      رأي وكيل المدرسة
                      <textarea rows={4} value={viceOpinion} onChange={(e) => setViceOpinion(e.target.value)} placeholder="اكتب رأي وكيل المدرسة" />
                    </label>
                    <button className="btn primary" disabled={busy === "opinion:VICE_PRINCIPAL"} onClick={() => saveOpinion("VICE_PRINCIPAL")}>
                      حفظ رأي الوكيل
                    </button>
                  </div>
                )}
              </div>

              <div className="evaluation-modal-actions">
                <span className={`evaluation-status ${detail.status.toLowerCase()}`}>{statusLabel(detail.status)}</span>
                <button className="btn ghost" onClick={() => printReport(detail)}>طباعة التقرير</button>
              </div>
            </section>
          </div>
        )}
      </main>
    </>
  );
}
