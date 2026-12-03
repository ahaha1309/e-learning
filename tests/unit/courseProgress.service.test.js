// Kiểm thử cây tiến độ và khóa theo thứ tự (services/courseProgress.service.js)
const mongoose = require('mongoose');
const chain = (rows) => ({ sort: () => ({ lean: async () => rows }), select: () => ({ lean: async () => rows }), lean: async () => rows });

jest.mock('../../models/Lecture', () => ({ find: jest.fn() }));
jest.mock('../../models/Assignment', () => ({ find: jest.fn() }));
jest.mock('../../models/Exam', () => ({ find: jest.fn() }));
jest.mock('../../models/StudentProgress', () => ({ find: jest.fn() }));
const Lecture = require('../../models/Lecture');
const Assignment = require('../../models/Assignment');
const Exam = require('../../models/Exam');
const StudentProgress = require('../../models/StudentProgress');
const { computeCourseProgress, ITEM_STATUS } = require('../../services/courseProgress.service');

const id = () => new mongoose.Types.ObjectId();
const classroom = { _id: id(), name: 'Lớp thử' };
const L1 = { _id: id(), title: 'Bài 1', chapterTitle: 'Chương 1', orderIndex: 1, createdAt: new Date(1) };
const L2 = { _id: id(), title: 'Bài 2', chapterTitle: 'Chương 1', orderIndex: 2, createdAt: new Date(2) };
const L3 = { _id: id(), title: 'Bài 3', chapterTitle: 'Chương 1', orderIndex: 3, createdAt: new Date(3) };

function setup(doneLectureIds) {
  Lecture.find.mockReturnValue(chain([L1, L2, L3]));
  Assignment.find.mockReturnValue(chain([]));
  Exam.find.mockReturnValue(chain([]));
  StudentProgress.find.mockReturnValue(chain(doneLectureIds.map((x) => ({ itemType: 'LESSON', itemId: x }))));
}
const statuses = (tree) => tree.modules[0].children.map((c) => c.status);

describe('computeCourseProgress', () => {
  it('chưa học bài nào: bài 1 đang học, bài 2 và 3 bị khóa, tiến độ 0%', async () => {
    setup([]);
    const t = await computeCourseProgress(classroom, id());
    expect(statuses(t)).toEqual([ITEM_STATUS.IN_PROGRESS, ITEM_STATUS.LOCKED, ITEM_STATUS.LOCKED]);
    expect(t.progressPercent).toBe(0);
  });

  it('xong bài 1: bài 2 được mở, bài 3 vẫn khóa, tiến độ 33%', async () => {
    setup([L1._id]);
    const t = await computeCourseProgress(classroom, id());
    expect(statuses(t)).toEqual([ITEM_STATUS.COMPLETED, ITEM_STATUS.IN_PROGRESS, ITEM_STATUS.LOCKED]);
    expect(t.progressPercent).toBe(33);
  });

  it('xong cả 3 bài: tiến độ 100%', async () => {
    setup([L1._id, L2._id, L3._id]);
    const t = await computeCourseProgress(classroom, id());
    expect(statuses(t)).toEqual([ITEM_STATUS.COMPLETED, ITEM_STATUS.COMPLETED, ITEM_STATUS.COMPLETED]);
    expect(t.progressPercent).toBe(100);
  });

  it('chỉ lấy nội dung đã xuất bản (truy vấn có isPublished: true)', async () => {
    setup([]);
    await computeCourseProgress(classroom, id());
    expect(Lecture.find.mock.calls[0][0]).toMatchObject({ isPublished: true });
    expect(Assignment.find.mock.calls[0][0]).toMatchObject({ isPublished: true });
    expect(Exam.find.mock.calls[0][0]).toMatchObject({ isPublished: true });
  });
});
