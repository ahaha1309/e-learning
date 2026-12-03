const { validationResult } = require('express-validator');
const Classroom = require('../../models/Classroom');
const Lecture = require('../../models/Lecture');
const { buildPreviewModel } = require('../../helper/lecturePreview');
const { sanitizeRichHtml } = require('../../helper/sanitize');
const { removeLocalUpload } = require('../../helper/fileCleanup');

function formatValidationErrors(req) {
  const result = validationResult(req);
  return result.isEmpty() ? null : result.array().map((item) => item.msg).join('. ');
}

async function renderLectureIndex(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lectures = await Lecture.find({ classroom: classroom.id, teacher: req.user.id }).sort({ chapterTitle: 1, orderIndex: 1, createdAt: 1 });

    return res.render('teacher/lectures/index', {
      title: `${classroom.name} lectures`,
      classroom,
      lectures,
      feedback: req.query.feedback || null,
    });
  } catch (error) {
    return next(error);
  }
}

async function renderCreateLecture(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    return res.render('teacher/lectures/new', {
      title: 'Create lecture',
      classroom,
      formData: {},
      errorMessage: null,
    });
  } catch (error) {
    return next(error);
  }
}

// Xác định loại tài nguyên từ tệp tải lên
function detectResourceType(file) {
  if (file.mimetype.startsWith('video')) return 'video';
  if (file.mimetype.startsWith('image')) return 'image';
  if (file.mimetype === 'application/pdf') return 'pdf';
  return 'document';
}

async function createLectureHandler(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const validationMessage = req.fileValidationError || formatValidationErrors(req);
    if (validationMessage) {
      return res.status(422).render('teacher/lectures/new', {
        title: 'Create lecture',
        classroom,
        formData: req.body,
        errorMessage: validationMessage,
      });
    }

    const resourceUrl = req.file ? '/uploads/lectures/' + req.file.filename : '';
    const resourceType = req.file
      ? detectResourceType(req.file)
      : (req.body.resourceType || 'text');

    const lecture = new Lecture({
      classroom: classroom.id,
      teacher: req.user.id,
      chapterTitle: req.body.chapterTitle,
      title: req.body.title,
      summary: sanitizeRichHtml(req.body.summary || ''),
      content: sanitizeRichHtml(req.body.content || ''),
      resourceUrl,
      resourceType,
      orderIndex: Number(req.body.orderIndex || 0),
      isPublished: req.body.isPublished === 'true',
    });

    await lecture.save();
    return res.redirect(`/teacher/classrooms/${classroom.id}/lectures?feedback=${encodeURIComponent('Lecture created.')}`);
  } catch (error) {
    return next(error);
  }
}

async function renderLectureDetail(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: classroom.id, teacher: req.user.id });
    if (!lecture) {
      return res.status(404).render('errors/404', {
        title: 'Lecture not found',
        path: req.originalUrl,
      });
    }


    return res.render('teacher/lectures/show', {
      title: lecture.title,
      classroom,
      lecture,
      preview: buildPreviewModel(lecture),
    });
  } catch (error) {
    return next(error);
  }
}

async function renderLecturePreview(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', {
        title: 'Classroom not found',
        path: req.originalUrl,
      });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: classroom.id, teacher: req.user.id });
    if (!lecture) {
      return res.status(404).render('errors/404', {
        title: 'Lecture not found',
        path: req.originalUrl,
      });
    }

    return res.render('teacher/lectures/preview', {
      title: `${lecture.title} preview`,
      classroom,
      lecture,
      preview: buildPreviewModel(lecture),
    });
  } catch (error) {
    return next(error);
  }
}

async function renderEditLecture(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', { title: 'Classroom not found', path: req.originalUrl });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: classroom.id, teacher: req.user.id });
    if (!lecture) {
      return res.status(404).render('errors/404', { title: 'Lecture not found', path: req.originalUrl });
    }

    return res.render('teacher/lectures/edit', {
      title: `Edit: ${lecture.title}`,
      classroom,
      lecture,
      formData: lecture,
      errorMessage: null,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateLectureHandler(req, res, next) {
  try {
    const classroom = await Classroom.findOne({ _id: req.params.classroomId, teacher: req.user.id });
    if (!classroom) {
      return res.status(404).render('errors/404', { title: 'Classroom not found', path: req.originalUrl });
    }

    const lecture = await Lecture.findOne({ _id: req.params.lectureId, classroom: classroom.id, teacher: req.user.id });
    if (!lecture) {
      return res.status(404).render('errors/404', { title: 'Lecture not found', path: req.originalUrl });
    }

    const validationMessage = req.fileValidationError || formatValidationErrors(req);
    if (validationMessage) {
      return res.status(422).render('teacher/lectures/edit', {
        title: `Edit: ${lecture.title}`,
        classroom,
        lecture,
        formData: req.body,
        errorMessage: validationMessage,
      });
    }

    // Giữ lại URL tệp cũ để xóa khỏi ổ đĩa sau khi lưu thành công
    const previousResourceUrl = lecture.resourceUrl;

    if (req.file) {
      lecture.resourceUrl = '/uploads/lectures/' + req.file.filename;
      lecture.resourceType = detectResourceType(req.file);
    } else if (req.body.resourceType && req.body.resourceType !== lecture.resourceType) {
      lecture.resourceType = req.body.resourceType;
    }

    lecture.chapterTitle = req.body.chapterTitle;
    lecture.title = req.body.title;
    lecture.summary = sanitizeRichHtml(req.body.summary || '');
    lecture.content = sanitizeRichHtml(req.body.content || '');
    lecture.orderIndex = Number(req.body.orderIndex || 0);
    lecture.isPublished = req.body.isPublished === 'true';

    await lecture.save();

    // Tệp bài giảng cũ đã bị thay (bằng tệp mới hoặc bằng URL ngoài) -> xóa khỏi ổ đĩa,
    // trừ khi vẫn còn bài giảng khác đang dùng chung đường dẫn đó.
    if (previousResourceUrl && previousResourceUrl !== lecture.resourceUrl) {
      const stillUsed = await Lecture.exists({ _id: { $ne: lecture._id }, resourceUrl: previousResourceUrl });
      if (!stillUsed) {
        await removeLocalUpload(previousResourceUrl, 'lectures');
      }
    }

    return res.redirect(`/teacher/classrooms/${classroom.id}/lectures/${lecture.id}?feedback=${encodeURIComponent('Lecture updated.')}`);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  renderLectureIndex,
  renderCreateLecture,
  createLectureHandler,
  renderLectureDetail,
  renderLecturePreview,
  renderEditLecture,
  updateLectureHandler,
};
