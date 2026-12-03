// Kiểm thử quyền truy cập chat nhóm lớp (controller/chat.controller.js)
const mongoose = require('mongoose');
jest.mock('../../models/Classroom', () => ({ exists: jest.fn() }));
jest.mock('../../models/ClassroomMember', () => ({ exists: jest.fn() }));
jest.mock('../../models/ChatMessage', () => ({ find: jest.fn(() => ({ populate: () => ({ sort: () => ({ limit: async () => [] }) }) })) }));
const Classroom = require('../../models/Classroom');
const ClassroomMember = require('../../models/ClassroomMember');
const { getClassroomMessagesApi } = require('../../controller/chat.controller');

function mockRes() { const r = {}; r.status = jest.fn(() => r); r.json = jest.fn(() => r); return r; }
const cid = new mongoose.Types.ObjectId().toString();
const call = async (user, classroomId = cid) => { const res = mockRes(); await getClassroomMessagesApi({ user, params: { classroomId }, query: {} }, res, jest.fn()); return res; };

describe('Chat nhóm lớp – kiểm tra quyền', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sinh viên không thuộc lớp → 403', async () => {
    Classroom.exists.mockResolvedValue(null); ClassroomMember.exists.mockResolvedValue(null);
    const res = await call({ id: 'u1', role: 'student' });
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('sinh viên đã được duyệt → được xem', async () => {
    Classroom.exists.mockResolvedValue(null); ClassroomMember.exists.mockResolvedValue({ _id: 'm1' });
    const res = await call({ id: 'u1', role: 'student' });
    expect(res.status).not.toHaveBeenCalledWith(403);
  });

  it('giảng viên chủ lớp → được xem', async () => {
    Classroom.exists.mockResolvedValue({ _id: cid }); ClassroomMember.exists.mockResolvedValue(null);
    const res = await call({ id: 't1', role: 'teacher' });
    expect(res.status).not.toHaveBeenCalledWith(403);
  });

  it('id lớp không hợp lệ → 403', async () => {
    const res = await call({ id: 'u1', role: 'student' }, 'abc');
    expect(res.status).toHaveBeenCalledWith(403);
  });
});
