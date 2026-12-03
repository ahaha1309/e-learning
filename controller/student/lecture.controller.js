const ClassroomMember = require('../../models/ClassroomMember');
const Lecture = require('../../models/Lecture');
const { markComplete, CONTENT_TYPES } = require('../../helper/progress');
const { buildPreviewModel } = require('../../helper/lecturePreview');
const { checkItemAccess } = require('../../services/completion.service');

function groupLecturesByChapter(lectures) {
  return lectures.reduce((groups, lecture) => {
    if (!groups[lecture.chapterTitle]) {
      groups[lecture.chapterTitle] = [];
    }

    groups[lecture.chapterTitle].push(lecture);
    return groups;
  }, {});
}

// ── Cross-classroom aggregator: all published lectures across the student's
// approved enrollments, grouped by classroom. Audit A2.
async function renderAllStudentLectures(req, res, next) {
  try {
    const memberships = await ClassroomMember.find({ student: req.user.id, status: 'approved' })
      .populate('classroom', 'name code isArchived').lean();
    const valid = memberships.filter(m => m.classroom && !m.classroom.isArchived);
    const classroomIds = valid.map(m => m.classroom._id);

    let groups = [];
    if (classroomIds.length) {
      const lectures = await Lecture.find({ classroom: { $in: classroomIds }, isPublished: true })
        .populate('classroom', 'name code').sort({ 'classroom.name': 1, chapterTitle: 1, orderIndex: 1, createdAt: 1 }).lean();
      const byClass = {};
      lectures.forEach(l => {
        const key = String(l.classroom._id);
        if (!byClass[key]) byClass[key] = { classroom: l.classroom, items: [] };
        byClass[key].items.push(l);
      });
      groups = Object.values(byClass);
    }

    return res.render('student/lectures/all', { title: 'Tất cả bài giảng', groups });
  } catch (error) {
    return next(error);
  }
}

async function renderStudentLectures(req, res, next) {
  try {
    const membership = await ClassroomMember.findOne({ classroom: req.params.classroomId, student: req.user.id, status: 'approved' }).populate('classroom');

    if (!membership) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lectures = await Lecture.find({ classroom: membership.classroom.id, isPublished: true }).sort({ chapterTitle: 1, orderIndex: 1, createdAt: 1 });
    const lecturesByChapter = groupLecturesByChapter(lectures);

    return res.render('student/lectures/index', {
      title: `${membership.classroom.name} lectures`,
      membership,
      lecturesByChapter,
    });
  } catch (error) {
    return next(error);
  }
}

async function renderStudentLectureDetail(req, res, next) {
  try {
    const membership = await ClassroomMember.findOne({ classroom: req.params.classroomId, student: req.user.id, status: 'approved' }).populate('classroom');

    if (!membership) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: membership.classroom.id, isPublished: true });

    if (!lecture) {
      return res.status(404).render('errors/404', {
        title: 'Lecture not found',
        path: req.originalUrl,
      });
    }

    // Server-side prerequisite gate (Track 3). The progress tree already shows
    // LOCKED items on the outline; this enforces it server-side so a student
    // can't bypass prerequisites by guessing the lecture URL. Reads the same
    // completion ledger the tree uses, so the two can never disagree.
    const access = await checkItemAccess({
      classroom: membership.classroom,
      studentId: req.user.id,
      itemType: CONTENT_TYPES.LESSON,
      itemId: lecture._id,
    });
    if (!access.allowed) {
      return res.status(403).render('errors/403', {
        title: 'Content locked',
        message: 'Complete the previous item in this module before continuing.',
        path: req.originalUrl,
      });
    }


    return res.render('student/lectures/show', {
      title: lecture.title,
      membership,
      lecture,
      preview: buildPreviewModel(lecture),
    });
  } catch (error) {
    return next(error);
  }
}

async function renderStudentLecturePreview(req, res, next) {
  try {
    const membership = await ClassroomMember.findOne({ classroom: req.params.classroomId, student: req.user.id, status: 'approved' }).populate('classroom');

    if (!membership) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: membership.classroom.id, isPublished: true });

    if (!lecture) {
      return res.status(404).render('errors/404', {
        title: 'Lecture not found',
        path: req.originalUrl,
      });
    }

    return res.render('student/lectures/preview', {
      title: `${lecture.title} preview`,
      membership,
      lecture,
      preview: buildPreviewModel(lecture),
    });
  } catch (error) {
    return next(error);
  }
}

// Records a lesson completion (the data that drives course progress). Idempotent:
// the unique index on StudentProgress guarantees one row per (student, classroom,
// item), so re-submitting just updates completedAt. Routed through the shared
// markComplete helper so lessons, assignments, and exams share one write path.
async function markLectureComplete(req, res, next) {
  try {
    const membership = await ClassroomMember.findOne({
      classroom: req.params.classroomId,
      student: req.user.id,
      status: 'approved',
    });

    if (!membership) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lecture = await Lecture.findOne({
      _id: req.params.lectureId,
      classroom: membership.classroom,
      isPublished: true,
    });

    if (!lecture) {
      return res.status(404).render('errors/404', {
        title: 'Lecture not found',
        path: req.originalUrl,
      });
    }

    // Cùng cổng tiên quyết với trang xem bài giảng: không cho đánh dấu hoàn thành
    // bài đang bị khóa bằng cách gửi POST trực tiếp tới .../complete.
    const access = await checkItemAccess({
      classroom: { _id: membership.classroom._id || membership.classroom },
      studentId: req.user.id,
      itemType: CONTENT_TYPES.LESSON,
      itemId: lecture._id,
    });
    if (!access.allowed) {
      return res.status(403).render('errors/403', {
        title: 'Content locked',
        message: 'Complete the previous item in this module before continuing.',
        path: req.originalUrl,
      });
    }

    await markComplete({
      student: req.user.id,
      classroom: String(membership.classroom._id || membership.classroom),
      itemType: CONTENT_TYPES.LESSON,
      itemId: lecture._id,
    });

    return res.redirect(`/student/classrooms/${membership.classroom._id}/lectures/${lecture._id}`);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  renderAllStudentLectures,
  renderStudentLectures,
  renderStudentLectureDetail,
  renderStudentLecturePreview,
  markLectureComplete,
};
