import {
  configureStore,
  createSlice,
  createAsyncThunk,
  createSelector,
} from "@reduxjs/toolkit";

const STORAGE_KEY = "attendpro_redux_state_v1";

export const loadPersistedState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
};

const SEED_STUDENTS = [
  { id: "BCA2301", name: "Souvik Baidya", department: "BCA", semester: "6", section: "3B", email: "souvik@college.edu" },
  { id: "BCA2302", name: "Ananya Sen", department: "BCA", semester: "6", section: "3B", email: "ananya@college.edu" },
  { id: "BCA2303", name: "Rohan Das", department: "BCA", semester: "6", section: "3B", email: "rohan@college.edu" },
  { id: "BCA2304", name: "Priya Ghosh", department: "BCA", semester: "6", section: "3A", email: "priya@college.edu" },
  { id: "CSE2305", name: "Arjun Roy", department: "CSE", semester: "4", section: "2A", email: "arjun@college.edu" },
  { id: "CSE2306", name: "Sneha Paul", department: "CSE", semester: "4", section: "2A", email: "sneha@college.edu" },
];

const SEED_ATTENDANCE = [
  { key: "BCA2301_Web Development_2026-12-04", studentId: "BCA2301", subject: "Web Development", date: "2026-12-04", status: "P" },
  { key: "BCA2302_Web Development_2026-12-04", studentId: "BCA2302", subject: "Web Development", date: "2026-12-04", status: "A" },
  { key: "BCA2303_Web Development_2026-12-04", studentId: "BCA2303", subject: "Web Development", date: "2026-12-04", status: "L" },
  { key: "BCA2301_Cybersecurity_2026-12-05", studentId: "BCA2301", subject: "Cybersecurity", date: "2026-12-05", status: "PL" },
  { key: "BCA2302_Cybersecurity_2026-12-05", studentId: "BCA2302", subject: "Cybersecurity", date: "2026-12-05", status: "A" },
  { key: "BCA2303_Cybersecurity_2026-12-05", studentId: "BCA2303", subject: "Cybersecurity", date: "2026-12-05", status: "E" },
  { key: "BCA2304_Web Development_2026-12-05", studentId: "BCA2304", subject: "Web Development", date: "2026-12-05", status: "P" },
  { key: "CSE2305_Machine Learning_2026-12-05", studentId: "CSE2305", subject: "Machine Learning", date: "2026-12-05", status: "P" },
  { key: "CSE2306_Machine Learning_2026-12-05", studentId: "CSE2306", subject: "Machine Learning", date: "2026-12-05", status: "A" },
];

export const makeRecordKey = (studentId, subject, date) =>
  `${studentId}_${subject}_${date}`;

/* =========================================
   1. ASYNC THUNKS (Simulated API Operations)
   ========================================= */
export const fetchStudentsAsync = createAsyncThunk(
  "students/fetchStudentsAsync",
  async (_, { getState }) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    const existing = getState().students.list;
    return existing.length > 0 ? existing : SEED_STUDENTS;
  }
);

export const saveAttendanceBatchAsync = createAsyncThunk(
  "attendance/saveAttendanceBatchAsync",
  async (entries) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return entries; // [{ studentId, subject, date, status }]
  }
);

/* =========================================
   2. STUDENTS SLICE (CRUD)
   ========================================= */
const studentsSlice = createSlice({
  name: "students",
  initialState: {
    list: SEED_STUDENTS,
    status: "idle", // idle | loading | succeeded | failed
    error: null,
  },
  reducers: {
    addStudent(state, action) {
      const exists = state.list.some((s) => s.id === action.payload.id);
      if (!exists) {
        state.list.push(action.payload);
      }
    },
    updateStudent(state, action) {
      const idx = state.list.findIndex((s) => s.id === action.payload.id);
      if (idx !== -1) {
        state.list[idx] = action.payload;
      }
    },
    deleteStudent(state, action) {
      state.list = state.list.filter((s) => s.id !== action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchStudentsAsync.pending, (state) => {
        state.status = "loading";
        state.error = null;
      })
      .addCase(fetchStudentsAsync.fulfilled, (state, action) => {
        state.status = "succeeded";
        state.list = action.payload;
      })
      .addCase(fetchStudentsAsync.rejected, (state, action) => {
        state.status = "failed";
        state.error = action.error.message || "Failed to load students.";
      });
  },
});

export const { addStudent, updateStudent, deleteStudent } =
  studentsSlice.actions;

/* =========================================
   3. ATTENDANCE SLICE (Duplicate-Safe Upsert)
   ========================================= */
const attendanceSlice = createSlice({
  name: "attendance",
  initialState: {
    records: SEED_ATTENDANCE,
    saveStatus: "idle",
    lastSavedAt: null,
    error: null,
  },
  reducers: {
    markAttendance(state, action) {
      const { studentId, subject, date, status } = action.payload;
      const key = makeRecordKey(studentId, subject, date);
      const existingIdx = state.records.findIndex((r) => r.key === key);
      if (existingIdx !== -1) {
        // Update existing record instead of duplicating
        state.records[existingIdx].status = status;
      } else {
        state.records.push({ key, studentId, subject, date, status });
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(saveAttendanceBatchAsync.pending, (state) => {
        state.saveStatus = "loading";
        state.error = null;
      })
      .addCase(saveAttendanceBatchAsync.fulfilled, (state, action) => {
        state.saveStatus = "succeeded";
        state.lastSavedAt = new Date().toISOString();
        action.payload.forEach(({ studentId, subject, date, status }) => {
          const key = makeRecordKey(studentId, subject, date);
          const idx = state.records.findIndex((r) => r.key === key);
          if (idx !== -1) {
            state.records[idx].status = status;
          } else {
            state.records.push({ key, studentId, subject, date, status });
          }
        });
      })
      .addCase(saveAttendanceBatchAsync.rejected, (state, action) => {
        state.saveStatus = "failed";
        state.error = action.error.message || "Failed to save attendance.";
      });
  },
});

export const { markAttendance } = attendanceSlice.actions;

/* =========================================
   4. SUBJECTS SLICE
   ========================================= */
const subjectsSlice = createSlice({
  name: "subjects",
  initialState: {
    list: [
      "Web Development",
      "Cybersecurity",
      "Machine Learning",
      "Database Systems",
      "Software Engineering",
    ],
  },
  reducers: {
    addSubject(state, action) {
      const name = action.payload.trim();
      if (name && !state.list.includes(name)) {
        state.list.push(name);
      }
    },
  },
});

export const { addSubject } = subjectsSlice.actions;

/* =========================================
   5. FILTERS SLICE (Search, Class, Report & Threshold)
   ========================================= */
const filtersSlice = createSlice({
  name: "filters",
  initialState: {
    searchQuery: "",
    department: "All",
    semester: "All",
    section: "All",
    threshold: 45, // Configurable low-attendance threshold (%)
    // Report filters
    reportType: "daily", // daily | monthly
    reportStudentId: "All",
    reportSubject: "All",
    reportSemester: "All",
    startDate: "",
    endDate: "",
  },
  reducers: {
    setFilter(state, action) {
      const { key, value } = action.payload;
      state[key] = value;
    },
    resetStudentFilters(state) {
      state.searchQuery = "";
      state.department = "All";
      state.semester = "All";
      state.section = "All";
    },
    resetReportFilters(state) {
      state.reportStudentId = "All";
      state.reportSubject = "All";
      state.reportSemester = "All";
      state.startDate = "";
      state.endDate = "";
    },
  },
});

export const { setFilter, resetStudentFilters, resetReportFilters } =
  filtersSlice.actions;

/* =========================================
   6. MEMOIZED SELECTORS (Derived State & Reports)
   ========================================= */
// Attended statuses: Present (P), Internship Placed (PL), Official Engagement (E), Late (L)
const isAttended = (status) => ["P", "PL", "E", "L"].includes(status);

export const selectFilteredStudents = createSelector(
  [(s) => s.students.list, (s) => s.filters],
  (students, f) => {
    const q = f.searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      const matchQuery =
        !q ||
        st.id.toLowerCase().includes(q) ||
        st.name.toLowerCase().includes(q);
      const matchDept = f.department === "All" || st.department === f.department;
      const matchSem = f.semester === "All" || st.semester === f.semester;
      const matchSec = f.section === "All" || st.section === f.section;
      return matchQuery && matchDept && matchSem && matchSec;
    });
  }
);

export const selectStudentStats = createSelector(
  [(s) => s.students.list, (s) => s.attendance.records, (s) => s.filters.threshold],
  (students, records, threshold) => {
    return students.map((st) => {
      const stRecords = records.filter((r) => r.studentId === st.id);
      const total = stRecords.length;
      const attended = stRecords.filter((r) => isAttended(r.status)).length;
      const present = stRecords.filter((r) => r.status === "P").length;
      const absent = stRecords.filter((r) => r.status === "A").length;
      const late = stRecords.filter((r) => r.status === "L").length;
      const placed = stRecords.filter((r) => r.status === "PL").length;
      const official = stRecords.filter((r) => r.status === "E").length;
      const percentage = total > 0 ? Math.round((attended / total) * 100) : 0;

      return {
        ...st,
        total,
        attended,
        present,
        absent,
        late,
        placed,
        official,
        percentage,
        belowThreshold: total > 0 && percentage < Number(threshold),
      };
    });
  }
);

export const selectOverallSummary = createSelector(
  [(s) => s.students.list, (s) => s.attendance.records],
  (students, records) => {
    const totalStudents = students.length;
    const presentCount = records.filter((r) =>
      ["P", "PL", "E"].includes(r.status)
    ).length;
    const absentCount = records.filter((r) => r.status === "A").length;
    const lateCount = records.filter((r) => r.status === "L").length;
    return { totalStudents, presentCount, absentCount, lateCount };
  }
);

export const selectSubjectSummary = createSelector(
  [(s) => s.subjects.list, (s) => s.attendance.records],
  (subjects, records) => {
    return subjects.map((subject) => {
      const subRecords = records.filter((r) => r.subject === subject);
      const total = subRecords.length;
      const attended = subRecords.filter((r) => isAttended(r.status)).length;
      const percentage = total > 0 ? Math.round((attended / total) * 100) : 0;
      return { subject, total, attended, percentage };
    });
  }
);

export const selectFilteredReportRecords = createSelector(
  [(s) => s.attendance.records, (s) => s.students.list, (s) => s.filters],
  (records, students, f) => {
    const studentMap = Object.fromEntries(students.map((st) => [st.id, st]));
    return records
      .map((rec) => ({
        ...rec,
        student: studentMap[rec.studentId],
      }))
      .filter((rec) => {
        if (!rec.student) return false;
        const matchStudent =
          f.reportStudentId === "All" || rec.studentId === f.reportStudentId;
        const matchSubject =
          f.reportSubject === "All" || rec.subject === f.reportSubject;
        const matchSem =
          f.reportSemester === "All" || rec.student.semester === f.reportSemester;
        const matchStart = !f.startDate || rec.date >= f.startDate;
        const matchEnd = !f.endDate || rec.date <= f.endDate;
        return matchStudent && matchSubject && matchSem && matchStart && matchEnd;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }
);

/* =========================================
   7. CUSTOM MIDDLEWARE (Logger + Persistence)
   ========================================= */
const loggerAndPersistMiddleware = (storeAPI) => (next) => (action) => {
  const result = next(action);
  if (typeof window !== "undefined") {
    console.log(
      `%c[AttendPro Redux] ${action.type}`,
      "color: #10b981; font-weight: bold;",
      action.payload ?? ""
    );
    try {
      const state = storeAPI.getState();
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          students: { ...state.students, status: "idle", error: null },
          attendance: { ...state.attendance, saveStatus: "idle", error: null },
          subjects: state.subjects,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }
  return result;
};

export const createAppStore = (preloadedState) =>
  configureStore({
    reducer: {
      students: studentsSlice.reducer,
      attendance: attendanceSlice.reducer,
      subjects: subjectsSlice.reducer,
      filters: filtersSlice.reducer,
    },
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(loggerAndPersistMiddleware),
  });

export const store = createAppStore(loadPersistedState());