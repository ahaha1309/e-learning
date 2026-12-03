const express = require('express');
const { csrfProtection } = require('../middleware/csrf');
const { requireAuth, requireRole } = require('../middleware/rbac');
const { classroomIdRules } = require('../validate/student/classroom.validate');
const {
  renderStudentExams,
  renderTakeExam,
  submitExamHandler,
  autosaveExamHandler,
  renderExamResult
} = require('../controller/student/exam.controller');
const { uploadSubmissionFile } = require('../middleware/submissionUpload');

const router = express.Router({ mergeParams: true });

router.use(requireAuth, requireRole('student'));

router.get('/', classroomIdRules, renderStudentExams);

// Fallback detail route: redirects to /take (which handles max attempts and redirects to /result if needed)
router.get('/:examId', classroomIdRules, (req, res) => {
  res.redirect(`/student/classrooms/${req.params.classroomId}/exams/${req.params.examId}/take`);
});

router.get('/:examId/take', classroomIdRules, renderTakeExam);
router.post('/:examId/password', classroomIdRules, require('../controller/student/exam.controller').verifyExamPasswordHandler);
router.post('/:examId/submit', classroomIdRules, uploadSubmissionFile, csrfProtection, submitExamHandler);
// Tự lưu bản nháp đáp án (JSON) trong lúc làm bài
router.post('/:examId/autosave', classroomIdRules, autosaveExamHandler);
router.get('/:examId/result', classroomIdRules, renderExamResult);

module.exports = router;
