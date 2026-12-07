import { describe, it, expect } from "vitest";
import {
  createAppStore,
  addStudent,
  markAttendance,
  setFilter,
  selectStudentStats,
  saveAttendanceBatchAsync,
} from "./store";

describe("Student Attendance Management Redux Store", () => {
  it("adds a student and prevents duplicate attendance entries for same student, subject, and date", () => {
    const store = createAppStore();
    store.dispatch(
      addStudent({
        id: "TEST01",
        name: "Test Student",
        department: "BCA",
        semester: "6",
        section: "3B",
        email: "test@college.edu",
      })
    );

    store.dispatch(
      markAttendance({
        studentId: "TEST01",
        subject: "Web Development",
        date: "2026-12-06",
        status: "A",
      })
    );
    // Marking again for the same student/subject/date should update, not duplicate
    store.dispatch(
      markAttendance({
        studentId: "TEST01",
        subject: "Web Development",
        date: "2026-12-06",
        status: "P",
      })
    );

    const matching = store
      .getState()
      .attendance.records.filter(
        (r) => r.studentId === "TEST01" && r.date === "2026-12-06"
      );
    expect(matching).toHaveLength(1);
    expect(matching[0].status).toBe("P");
  });

  it("calculates attendance percentage and flags students below configurable threshold", async () => {
    const store = createAppStore();
    store.dispatch(
      addStudent({
        id: "TEST02",
        name: "Low Attendee",
        department: "BCA",
        semester: "6",
        section: "3B",
        email: "low@college.edu",
      })
    );

    await store.dispatch(
      saveAttendanceBatchAsync([
        { studentId: "TEST02", subject: "Cybersecurity", date: "2026-12-01", status: "P" },
        { studentId: "TEST02", subject: "Cybersecurity", date: "2026-12-02", status: "A" },
        { studentId: "TEST02", subject: "Cybersecurity", date: "2026-12-03", status: "A" },
      ])
    );

    store.dispatch(setFilter({ key: "threshold", value: 45 }));
    const stats = selectStudentStats(store.getState()).find(
      (s) => s.id === "TEST02"
    );

    expect(stats.total).toBe(3);
    expect(stats.percentage).toBe(33);
    expect(stats.belowThreshold).toBe(true);
  });
});