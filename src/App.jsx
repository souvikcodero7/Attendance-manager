import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  fetchStudentsAsync,
  addStudent,
  updateStudent,
  deleteStudent,
  saveAttendanceBatchAsync,
  setFilter,
  resetStudentFilters,
  resetReportFilters,
  selectFilteredStudents,
  selectStudentStats,
  selectOverallSummary,
  selectSubjectSummary,
  selectFilteredReportRecords,
  makeRecordKey,
} from "./store";
import "./App.css";

const STATUS_OPTIONS = [
  { code: "P", label: "Present (P)", color: "#10b981" },
  { code: "A", label: "Absent (A)", color: "#ef4444" },
  { code: "L", label: "Late (L)", color: "#f59e0b" },
  { code: "PL", label: "Internship Placed (PL)", color: "#6366f1" },
  { code: "E", label: "Official Engagement (E)", color: "#06b6d4" },
];

const emptyStudent = {
  id: "",
  name: "",
  department: "BCA",
  semester: "6",
  section: "3B",
  email: "",
};

export default function App() {
  const dispatch = useDispatch();

  const [activeTab, setActiveTab] = useState("dashboard"); // dashboard | mark | students | reports

  // Redux state
  const students = useSelector((s) => s.students.list);
  const studentStatus = useSelector((s) => s.students.status);
  const subjects = useSelector((s) => s.subjects.list);
  const records = useSelector((s) => s.attendance.records);
  const saveStatus = useSelector((s) => s.attendance.saveStatus);
  const filters = useSelector((s) => s.filters);

  const filteredStudents = useSelector(selectFilteredStudents);
  const studentStats = useSelector(selectStudentStats);
  const summary = useSelector(selectOverallSummary);
  const subjectSummary = useSelector(selectSubjectSummary);
  const reportRecords = useSelector(selectFilteredReportRecords);

  // Student CRUD form state
  const [studentForm, setStudentForm] = useState(emptyStudent);
  const [editingStudentId, setEditingStudentId] = useState(null);

  // Mark Attendance class selection
  const [markDate, setMarkDate] = useState("2026-12-06");
  const [markSubject, setMarkSubject] = useState("Web Development");
  const [markSemester, setMarkSemester] = useState("6");
  const [markSection, setMarkSection] = useState("3B");
  const [draftMarks, setDraftMarks] = useState({});
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (studentStatus === "idle") {
      dispatch(fetchStudentsAsync());
    }
  }, [studentStatus, dispatch]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  // Students registered for the selected class in "Mark Attendance"
  const classStudents = useMemo(
    () =>
      students.filter(
        (st) =>
          (markSemester === "All" || st.semester === markSemester) &&
          (markSection === "All" || st.section === markSection)
      ),
    [students, markSemester, markSection]
  );

  // Pre-fill existing attendance marks for the selected class/subject/date
  useEffect(() => {
    const initial = {};
    classStudents.forEach((st) => {
      const key = makeRecordKey(st.id, markSubject, markDate);
      const found = records.find((r) => r.key === key);
      initial[st.id] = found ? found.status : "P";
    });
    setDraftMarks(initial);
  }, [classStudents, markSubject, markDate, records]);

  // Save attendance batch via Async Thunk
  const handleSaveAttendance = async () => {
    const entries = classStudents.map((st) => ({
      studentId: st.id,
      subject: markSubject,
      date: markDate,
      status: draftMarks[st.id] || "P",
    }));
    if (entries.length === 0) return;
    await dispatch(saveAttendanceBatchAsync(entries));
    showToast(`Attendance saved for ${entries.length} students (${markDate}).`);
  };

  // Student CRUD handlers
  const handleStudentSubmit = (e) => {
    e.preventDefault();
    if (!studentForm.id.trim() || !studentForm.name.trim()) return;
    if (editingStudentId) {
      dispatch(updateStudent(studentForm));
      showToast("Student record updated.");
      setEditingStudentId(null);
    } else {
      dispatch(addStudent({ ...studentForm, id: studentForm.id.trim().toUpperCase() }));
      showToast("New student added.");
    }
    setStudentForm(emptyStudent);
  };

  const handleEditStudent = (st) => {
    setEditingStudentId(st.id);
    setStudentForm(st);
  };

  // Daily vs Monthly grouped report
  const groupedReport = useMemo(() => {
    const map = {};
    reportRecords.forEach((rec) => {
      const groupKey =
        filters.reportType === "monthly" ? rec.date.slice(0, 7) : rec.date;
      if (!map[groupKey]) {
        map[groupKey] = { period: groupKey, total: 0, present: 0, absent: 0, late: 0 };
      }
      map[groupKey].total += 1;
      if (["P", "PL", "E"].includes(rec.status)) map[groupKey].present += 1;
      if (rec.status === "A") map[groupKey].absent += 1;
      if (rec.status === "L") map[groupKey].late += 1;
    });
    return Object.values(map).sort((a, b) => b.period.localeCompare(a.period));
  }, [reportRecords, filters.reportType]);

  // Export filtered report to CSV
  const exportToCSV = () => {
    const headers = [
      "Date",
      "Student ID",
      "Student Name",
      "Department",
      "Semester",
      "Section",
      "Subject",
      "Status",
    ];
    const rows = reportRecords.map((r) => [
      r.date,
      r.studentId,
      `"${r.student.name}"`,
      r.student.department,
      r.student.semester,
      r.student.section,
      `"${r.subject}"`,
      r.status,
    ]);
    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance_report_${filters.reportType}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("CSV report exported!");
  };

  const lowAttendanceStudents = studentStats.filter((s) => s.belowThreshold);

  const pieData = [
    { name: "Present / PL / E", value: summary.presentCount, color: "#10b981" },
    { name: "Absent", value: summary.absentCount, color: "#ef4444" },
    { name: "Late", value: summary.lateCount, color: "#f59e0b" },
  ].filter((d) => d.value > 0);

  return (
    <div className="app-shell">
      {/* Navbar */}
      <header className="navbar">
        <div className="nav-inner">
          <div className="brand">
            <span className="brand-icon">🎓</span>
            <div>
              <h1>AttendPro</h1>
              <span className="brand-sub">Redux Toolkit Attendance System</span>
            </div>
          </div>

          <nav className="nav-tabs">
            {[
              ["dashboard", "Dashboard"],
              ["mark", "Mark Attendance"],
              ["students", "Students"],
              ["reports", "Reports & CSV"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={activeTab === id ? "active" : ""}
                onClick={() => setActiveTab(id)}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="main-container">
        {/* ================= 1. DASHBOARD & CHARTS ================= */}
        {activeTab === "dashboard" && (
          <>
            <section className="kpi-grid">
              <div className="kpi-card">
                <span>Total Students</span>
                <strong>{summary.totalStudents}</strong>
              </div>
              <div className="kpi-card green">
                <span>Present / PL / E</span>
                <strong>{summary.presentCount}</strong>
              </div>
              <div className="kpi-card red">
                <span>Absent Entries</span>
                <strong>{summary.absentCount}</strong>
              </div>
              <div className="kpi-card amber">
                <span>Late Entries</span>
                <strong>{summary.lateCount}</strong>
              </div>
            </section>

            {/* Threshold Control & Low Attendance Alert */}
            <section className="panel threshold-bar">
              <div>
                <h3>Low Attendance Monitor</h3>
                <p className="muted">
                  Students below <strong>{filters.threshold}%</strong> attendance
                  are flagged automatically.
                </p>
              </div>
              <label className="threshold-input">
                Threshold (%):
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={filters.threshold}
                  onChange={(e) =>
                    dispatch(
                      setFilter({ key: "threshold", value: Number(e.target.value) })
                    )
                  }
                />
              </label>
            </section>

            {lowAttendanceStudents.length > 0 && (
              <section className="alert-box">
                <strong>
                  ⚠ {lowAttendanceStudents.length} student(s) below {filters.threshold}%:
                </strong>{" "}
                {lowAttendanceStudents
                  .map((s) => `${s.name} (${s.percentage}%)`)
                  .join(", ")}
              </section>
            )}

            {/* Charts */}
            <section className="charts-grid">
              <div className="panel">
                <h3>Attendance % by Subject</h3>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={subjectSummary}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#243047" />
                      <XAxis dataKey="subject" stroke="#94a3b8" fontSize={12} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" unit="%" />
                      <Tooltip />
                      <Bar dataKey="percentage" name="Attendance %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="panel">
                <h3>Overall Status Split</h3>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="48%"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={4}
                      >
                        {pieData.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </section>

            {/* Individual Student Attendance Summary */}
            <section className="panel">
              <h3>Student-Wise Attendance Summary</h3>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Dept / Sem / Sec</th>
                      <th>Classes</th>
                      <th>P / PL / E / L</th>
                      <th>Absent</th>
                      <th>Attendance %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studentStats.map((st) => (
                      <tr key={st.id}>
                        <td><strong>{st.id}</strong></td>
                        <td>{st.name}</td>
                        <td>{st.department} • Sem {st.semester} • {st.section}</td>
                        <td>{st.total}</td>
                        <td>{st.attended}</td>
                        <td>{st.absent}</td>
                        <td>
                          <span
                            className={`pct-badge ${
                              st.belowThreshold ? "low" : "ok"
                            }`}
                          >
                            {st.percentage}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* ================= 2. MARK ATTENDANCE ================= */}
        {activeTab === "mark" && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Mark / Update Attendance</h2>
                <p className="muted">
                  Duplicate entries for the same student, subject, and date are
                  automatically prevented.
                </p>
              </div>
              <button
                className="btn-primary"
                onClick={handleSaveAttendance}
                disabled={saveStatus === "loading" || classStudents.length === 0}
              >
                {saveStatus === "loading" ? "Saving..." : "Save Attendance"}
              </button>
            </div>

            <div className="controls-row">
              <label>
                Date
                <input
                  type="date"
                  value={markDate}
                  onChange={(e) => setMarkDate(e.target.value)}
                />
              </label>
              <label>
                Subject
                <select
                  value={markSubject}
                  onChange={(e) => setMarkSubject(e.target.value)}
                >
                  {subjects.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Semester
                <select
                  value={markSemester}
                  onChange={(e) => setMarkSemester(e.target.value)}
                >
                  <option value="All">All Semesters</option>
                  {["1", "2", "3", "4", "5", "6", "7", "8"].map((sem) => (
                    <option key={sem} value={sem}>
                      Semester {sem}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Section
                <select
                  value={markSection}
                  onChange={(e) => setMarkSection(e.target.value)}
                >
                  <option value="All">All Sections</option>
                  {["2A", "3A", "3B"].map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {classStudents.length === 0 ? (
              <p className="empty-msg">No students registered for this class filter.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Student ID</th>
                      <th>Name</th>
                      <th>Department</th>
                      <th>Mark Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {classStudents.map((st) => (
                      <tr key={st.id}>
                        <td><strong>{st.id}</strong></td>
                        <td>{st.name}</td>
                        <td>{st.department} ({st.section})</td>
                        <td>
                          <div className="status-pills">
                            {STATUS_OPTIONS.map((opt) => (
                              <button
                                key={opt.code}
                                type="button"
                                className={`pill ${
                                  draftMarks[st.id] === opt.code ? "selected" : ""
                                }`}
                                style={
                                  draftMarks[st.id] === opt.code
                                    ? { backgroundColor: opt.color, borderColor: opt.color }
                                    : undefined
                                }
                                onClick={() =>
                                  setDraftMarks((prev) => ({
                                    ...prev,
                                    [st.id]: opt.code,
                                  }))
                                }
                                title={opt.label}
                              >
                                {opt.code}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ================= 3. STUDENTS CRUD ================= */}
        {activeTab === "students" && (
          <div className="split-layout">
            <section className="panel">
              <h3>{editingStudentId ? "Edit Student" : "Add New Student"}</h3>
              <form className="stack-form" onSubmit={handleStudentSubmit}>
                <input
                  placeholder="Student ID (e.g., BCA2307)"
                  value={studentForm.id}
                  disabled={Boolean(editingStudentId)}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, id: e.target.value })
                  }
                  required
                />
                <input
                  placeholder="Full Name"
                  value={studentForm.name}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, name: e.target.value })
                  }
                  required
                />
                <input
                  type="email"
                  placeholder="Email Address"
                  value={studentForm.email}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, email: e.target.value })
                  }
                  required
                />
                <div className="row-3">
                  <select
                    value={studentForm.department}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, department: e.target.value })
                    }
                  >
                    <option value="BCA">BCA</option>
                    <option value="CSE">CSE</option>
                    <option value="ECE">ECE</option>
                  </select>
                  <select
                    value={studentForm.semester}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, semester: e.target.value })
                    }
                  >
                    {["1", "2", "3", "4", "5", "6", "7", "8"].map((s) => (
                      <option key={s} value={s}>Sem {s}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Section"
                    value={studentForm.section}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, section: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="btn-row">
                  <button type="submit" className="btn-primary">
                    {editingStudentId ? "Update Student" : "Add Student"}
                  </button>
                  {editingStudentId && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setEditingStudentId(null);
                        setStudentForm(emptyStudent);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </section>

            <section className="panel">
              <h3>Student Directory ({filteredStudents.length})</h3>
              <div className="controls-row compact">
                <input
                  placeholder="Search ID or name..."
                  value={filters.searchQuery}
                  onChange={(e) =>
                    dispatch(setFilter({ key: "searchQuery", value: e.target.value }))
                  }
                />
                <select
                  value={filters.department}
                  onChange={(e) =>
                    dispatch(setFilter({ key: "department", value: e.target.value }))
                  }
                >
                  <option value="All">All Depts</option>
                  <option value="BCA">BCA</option>
                  <option value="CSE">CSE</option>
                  <option value="ECE">ECE</option>
                </select>
                <select
                  value={filters.semester}
                  onChange={(e) =>
                    dispatch(setFilter({ key: "semester", value: e.target.value }))
                  }
                >
                  <option value="All">All Sems</option>
                  {["1", "2", "3", "4", "5", "6", "7", "8"].map((s) => (
                    <option key={s} value={s}>Sem {s}</option>
                  ))}
                </select>
                <button
                  className="btn-secondary"
                  onClick={() => dispatch(resetStudentFilters())}
                >
                  Reset
                </button>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name &amp; Email</th>
                      <th>Class</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((st) => (
                      <tr key={st.id}>
                        <td><strong>{st.id}</strong></td>
                        <td>
                          <div>{st.name}</div>
                          <small className="muted">{st.email}</small>
                        </td>
                        <td>{st.department} • S{st.semester} • {st.section}</td>
                        <td>
                          <div className="btn-row">
                            <button
                              className="btn-sm"
                              onClick={() => handleEditStudent(st)}
                            >
                              Edit
                            </button>
                            <button
                              className="btn-sm danger"
                              onClick={() => dispatch(deleteStudent(st.id))}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ================= 4. REPORTS & CSV EXPORT ================= */}
        {activeTab === "reports" && (
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Attendance Reports ({filters.reportType.toUpperCase()})</h2>
                <p className="muted">
                  Filter by student, subject, semester, or date range and export to CSV.
                </p>
              </div>
              <button className="btn-primary" onClick={exportToCSV}>
                ⬇ Export CSV
              </button>
            </div>

            <div className="controls-row">
              <select
                value={filters.reportType}
                onChange={(e) =>
                  dispatch(setFilter({ key: "reportType", value: e.target.value }))
                }
              >
                <option value="daily">Daily Report</option>
                <option value="monthly">Monthly Report</option>
              </select>

              <select
                value={filters.reportStudentId}
                onChange={(e) =>
                  dispatch(setFilter({ key: "reportStudentId", value: e.target.value }))
                }
              >
                <option value="All">All Students</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} — {s.name}
                  </option>
                ))}
              </select>

              <select
                value={filters.reportSubject}
                onChange={(e) =>
                  dispatch(setFilter({ key: "reportSubject", value: e.target.value }))
                }
              >
                <option value="All">All Subjects</option>
                {subjects.map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>

              <select
                value={filters.reportSemester}
                onChange={(e) =>
                  dispatch(setFilter({ key: "reportSemester", value: e.target.value }))
                }
              >
                <option value="All">All Semesters</option>
                {["1", "2", "3", "4", "5", "6", "7", "8"].map((sem) => (
                  <option key={sem} value={sem}>Sem {sem}</option>
                ))}
              </select>

              <input
                type="date"
                value={filters.startDate}
                onChange={(e) =>
                  dispatch(setFilter({ key: "startDate", value: e.target.value }))
                }
              />
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) =>
                  dispatch(setFilter({ key: "endDate", value: e.target.value }))
                }
              />
              <button
                className="btn-secondary"
                onClick={() => dispatch(resetReportFilters())}
              >
                Reset
              </button>
            </div>

            {/* Grouped Daily/Monthly Summary */}
            <h3 className="sub-heading">
              {filters.reportType === "monthly" ? "Monthly" : "Daily"} Summary
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{filters.reportType === "monthly" ? "Month" : "Date"}</th>
                    <th>Total Records</th>
                    <th>Present / PL / E</th>
                    <th>Absent</th>
                    <th>Late</th>
                  </tr>
                </thead>
                <tbody>
                  {groupedReport.map((g) => (
                    <tr key={g.period}>
                      <td><strong>{g.period}</strong></td>
                      <td>{g.total}</td>
                      <td>{g.present}</td>
                      <td>{g.absent}</td>
                      <td>{g.late}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Detailed Records */}
            <h3 className="sub-heading">Detailed Records ({reportRecords.length})</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Student</th>
                    <th>Subject</th>
                    <th>Semester</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reportRecords.map((r) => (
                    <tr key={r.key}>
                      <td>{r.date}</td>
                      <td>{r.student.name} ({r.studentId})</td>
                      <td>{r.subject}</td>
                      <td>Sem {r.student.semester}</td>
                      <td><strong>{r.status}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}