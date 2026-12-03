const Classroom = require('../../models/Classroom');
const ClassroomMember = require('../../models/ClassroomMember');
const Assignment = require('../../models/Assignment');
const Submission = require('../../models/Submission');
const Exam = require('../../models/Exam');
const ExamSubmission = require('../../models/ExamSubmission');
const AttendanceSession = require('../../models/AttendanceSession');
const AttendanceRecord = require('../../models/AttendanceRecord');
const mongoose = require('mongoose');
const NodeCache = require('node-cache');

const analyticsCache = new NodeCache({ stdTTL: 300 });

async function renderClassroomAnalytics(req, res, next) {
  try {
    const cacheKey = `classroom_analytics_${req.params.classroomId}`;
    // Xóa cache cũ để luôn lấy data mới nhất
    analyticsCache.del(cacheKey);

    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) return res.status(404).render('errors/404', { title: 'Classroom not found', path: req.originalUrl });

    // 1. Total Approved Students
    const studentCount = await ClassroomMember.countDocuments({ classroom: classroom._id, status: 'approved' });

    // 2. Average Score across all submissions (assignments + exams)
    const [assignmentAvgResult, examAvgResult] = await Promise.all([
      Submission.aggregate([
        { $match: { classroom: classroom._id, score: { $ne: null } } },
        { $group: { _id: null, avg: { $avg: '$score' }, count: { $sum: 1 } } },
      ]),
      ExamSubmission.aggregate([
        { $match: { classroom: classroom._id, score: { $ne: null }, gradingStatus: { $in: ['auto_graded', 'fully_graded'] } } },
        { $group: { _id: null, avg: { $avg: '$score' }, count: { $sum: 1 } } },
      ]),
    ]);

    const assignmentAvg = assignmentAvgResult.length > 0 ? assignmentAvgResult[0].avg : 0;
    const examAvg = examAvgResult.length > 0 ? examAvgResult[0].avg : 0;
    const combinedCount = (assignmentAvgResult[0]?.count || 0) + (examAvgResult[0]?.count || 0);
    const avgScore = combinedCount > 0
      ? (assignmentAvg * (assignmentAvgResult[0]?.count || 0) + examAvg * (examAvgResult[0]?.count || 0)) / combinedCount
      : null;

    // 3. Attendance Rate
    const sessionIds = await AttendanceSession.find({ classroom: classroom._id }).distinct('_id');
    let attendanceRate = null;
    if (sessionIds.length > 0 && studentCount > 0) {
      const totalPossible = sessionIds.length * studentCount;
      const presentCount = await AttendanceRecord.countDocuments({
        session: { $in: sessionIds },
        status: 'present',
      });
      attendanceRate = totalPossible > 0 ? (presentCount / totalPossible) * 100 : null;
    }

    // 4. Submission Rate (assignments)
    const assignments = await Assignment.find({ classroom: classroom._id }).distinct('_id');
    let submissionRate = null;
    if (assignments.length > 0 && studentCount > 0) {
      const totalPossible = assignments.length * studentCount;
      const actualSubmissions = await Submission.countDocuments({
        assignment: { $in: assignments },
        status: { $in: ['submitted', 'graded'] },
      });
      submissionRate = totalPossible > 0 ? (actualSubmissions / totalPossible) * 100 : null;
    }

    // 5. Grade Distribution — gộp toàn bộ ExamSubmission + Submission đã chấm trong lớp
    let distribution = {
      labels: ['0-20%', '21-40%', '41-60%', '61-80%', '81-100%'],
      data: [0, 0, 0, 0, 0],
    };
    let examTitle = 'Tất cả bài nộp';
    // Không còn chỉ lấy 1 kỳ thi mới nhất nữa
    const latestExam = null;

    // Lấy tất cả ExamSubmission đã chấm trong lớp (kèm totalPoints của exam)
    const allExamSubs = await ExamSubmission.find({
      classroom: classroom._id,
      gradingStatus: { $in: ['auto_graded', 'fully_graded'] },
      score: { $ne: null },
    }).populate('exam', 'totalPoints').lean();

    allExamSubs.forEach(sub => {
      const maxPts = sub.exam?.totalPoints || 1;
      const pct = Math.min(100, (sub.score / maxPts) * 100);
      if (pct <= 20) distribution.data[0]++;
      else if (pct <= 40) distribution.data[1]++;
      else if (pct <= 60) distribution.data[2]++;
      else if (pct <= 80) distribution.data[3]++;
      else distribution.data[4]++;
    });

    // Lấy tất cả Submission (bài tập) đã chấm trong lớp
    const allAssignSubs = await Submission.find({
      classroom: classroom._id,
      status: 'graded',
      score: { $ne: null },
    }).populate('assignment', 'totalPoints').lean();

    allAssignSubs.forEach(sub => {
      const maxPts = sub.assignment?.totalPoints || 10;
      const pct = Math.min(100, (sub.score / maxPts) * 100);
      if (pct <= 20) distribution.data[0]++;
      else if (pct <= 40) distribution.data[1]++;
      else if (pct <= 60) distribution.data[2]++;
      else if (pct <= 80) distribution.data[3]++;
      else distribution.data[4]++;
    });

    distribution.hasData = (allExamSubs.length + allAssignSubs.length) > 0;

    // 6. Top and At-Risk Students
    // Gộp cả ExamSubmission (bài thi, trừ FINAL) + Submission (bài tập đã chấm)
    const examsInClass = await Exam.find({ classroom: classroom._id, examCategory: { $ne: 'FINAL' } }).select('_id totalPoints').lean();
    const examIds = examsInClass.map(e => e._id);

    // --- ExamSubmission aggregate ---
    const examStats = await ExamSubmission.aggregate([
      { $match: { exam: { $in: examIds }, gradingStatus: { $in: ['auto_graded', 'fully_graded'] }, score: { $ne: null } } },
      {
        $lookup: {
          from: 'exams',
          localField: 'exam',
          foreignField: '_id',
          as: 'examData',
        },
      },
      { $unwind: '$examData' },
      {
        $group: {
          _id: '$student',
          totalScore: { $sum: '$score' },
          totalMaxScore: { $sum: '$examData.totalPoints' },
          count: { $sum: 1 },
        },
      },
    ]);

    // --- Submission (bài tập) aggregate ---
    const assignmentIds = await Assignment.find({ classroom: classroom._id }).distinct('_id');
    const assignStats = await Submission.aggregate([
      { $match: { assignment: { $in: assignmentIds }, status: 'graded', score: { $ne: null } } },
      {
        $lookup: {
          from: 'assignments',
          localField: 'assignment',
          foreignField: '_id',
          as: 'assignData',
        },
      },
      { $unwind: '$assignData' },
      {
        $group: {
          _id: '$student',
          totalScore: { $sum: '$score' },
          totalMaxScore: { $sum: '$assignData.totalPoints' },
          count: { $sum: 1 },
        },
      },
    ]);

    // --- Gộp 2 nguồn theo studentId ---
    const statMap = {};
    examStats.forEach(e => {
      const key = e._id.toString();
      statMap[key] = { studentId: e._id, totalScore: e.totalScore, totalMaxScore: e.totalMaxScore, count: e.count };
    });
    assignStats.forEach(a => {
      const key = a._id.toString();
      if (statMap[key]) {
        statMap[key].totalScore += a.totalScore;
        statMap[key].totalMaxScore += a.totalMaxScore;
        statMap[key].count += a.count;
      } else {
        statMap[key] = { studentId: a._id, totalScore: a.totalScore, totalMaxScore: a.totalMaxScore, count: a.count };
      }
    });

    const studentStats = Object.values(statMap).map(s => ({
      studentId: s.studentId,
      averagePercentage: s.totalMaxScore > 0 ? (s.totalScore / s.totalMaxScore) * 100 : 0,
      examsTaken: s.count,
    })).sort((a, b) => b.averagePercentage - a.averagePercentage);

    await mongoose.model('User').populate(studentStats, { path: 'studentId', select: 'name email avatar' });

    const topStudents = studentStats.slice(0, 5);
    const atRiskStudents = studentStats.filter(s => s.averagePercentage < 50).slice(0, 5);

    const renderData = {
      title: 'Classroom Analytics',
      classroom,
      studentCount,
      avgScore,
      attendanceRate,
      submissionRate,
      latestExam: { title: examTitle, distribution },
      topStudents,
      atRiskStudents,
    };

    analyticsCache.set(cacheKey, {
      ...renderData,
      classroom: classroom.toObject({ virtuals: true }),
    });

    return res.render('teacher/analytics/index', renderData);
  } catch (error) {
    return next(error);
  }
}

async function renderGlobalAnalytics(req, res, next) {
  try {
    const classrooms = await Classroom.find({ teacher: req.user.id, isArchived: false }).sort({ createdAt: -1 });
    return res.render('teacher/analytics/global', {
      title: 'Analytics',
      classrooms,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  renderClassroomAnalytics,
  renderGlobalAnalytics,
};
