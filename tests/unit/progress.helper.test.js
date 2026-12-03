// Kiểm thử ghi/xóa tiến độ (helper/progress.js)
jest.mock('../../models/StudentProgress', () => ({ findOneAndUpdate: jest.fn(async () => ({})), deleteMany: jest.fn(async () => ({ deletedCount: 1 })) }));
const StudentProgress = require('../../models/StudentProgress');
const { markComplete, unmarkComplete, CONTENT_TYPES } = require('../../helper/progress');

describe('helper/progress', () => {
  beforeEach(() => jest.clearAllMocks());

  it('markComplete ghi theo kiểu upsert (không tạo bản ghi trùng)', async () => {
    await markComplete({ student: 's1', classroom: 'c1', itemType: CONTENT_TYPES.LESSON, itemId: 'l1' });
    const [filter, , opts] = StudentProgress.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ classroom: 'c1', student: 's1', itemType: 'LESSON', itemId: 'l1' });
    expect(opts.upsert).toBe(true);
  });

  it('markComplete chỉ ghi điểm khi có truyền evidence.score', async () => {
    await markComplete({ student: 's1', classroom: 'c1', itemType: CONTENT_TYPES.ASSIGNMENT, itemId: 'a1', evidence: { maxScore: 10 } });
    const update = StudentProgress.findOneAndUpdate.mock.calls[0][1];
    expect(update.maxScore).toBe(10);
    expect(update).not.toHaveProperty('score');
  });

  it('unmarkComplete xóa bản ghi tiến độ khi bài nộp bị xóa', async () => {
    const n = await unmarkComplete({ student: 's1', itemType: CONTENT_TYPES.ASSIGNMENT, itemId: 'a1' });
    expect(StudentProgress.deleteMany).toHaveBeenCalledWith({ student: 's1', itemType: 'ASSIGNMENT', itemId: 'a1' });
    expect(n).toBe(1);
  });
});
