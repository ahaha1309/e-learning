const mongoose = require('mongoose');
const Classroom = require('../models/Classroom');

/**
 * Chặn sinh viên truy cập lớp học đã bị giảng viên xóa (lưu trữ - isArchived).
 * Dữ liệu điểm, bài nộp của lớp vẫn được giữ nguyên trong cơ sở dữ liệu,
 * nhưng sinh viên không còn xem hay tương tác với lớp đó.
 */
async function blockArchivedClassroom(req, res, next) {
  try {
    const { classroomId } = req.params;
    if (!classroomId || !mongoose.Types.ObjectId.isValid(classroomId)) return next();
    const classroom = await Classroom.findById(classroomId).select('isArchived').lean();
    if (classroom && classroom.isArchived) {
      const message = 'Lớp học này đã được giảng viên lưu trữ, bạn không thể truy cập nữa.';
      if (req.xhr || (req.headers.accept || '').includes('application/json') || req.is('application/json')) {
        return res.status(410).json({ ok: false, message });
      }
      return res.redirect('/student/classrooms?feedback=' + encodeURIComponent(message));
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { blockArchivedClassroom };
