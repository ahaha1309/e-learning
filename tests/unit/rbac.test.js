// Kiểm thử middleware phân quyền RBAC (middleware/rbac.js)
const { requireAuth, requireRole } = require('../../middleware/rbac');

function mockRes() {
  const res = {};
  res.status = jest.fn(() => res);
  res.render = jest.fn(() => res);
  res.redirect = jest.fn(() => res);
  return res;
}
const reqOf = (user) => ({ user, isAuthenticated: () => Boolean(user) });

describe('RBAC middleware', () => {
  it('chưa đăng nhập → chuyển hướng về /auth/login', () => {
    const res = mockRes(); const next = jest.fn();
    requireAuth(reqOf(null), res, next);
    expect(res.redirect).toHaveBeenCalledWith('/auth/login');
    expect(next).not.toHaveBeenCalled();
  });

  it('tài khoản chưa active (giảng viên chờ duyệt) → 403', () => {
    const res = mockRes(); const next = jest.fn();
    requireAuth(reqOf({ role: 'teacher', status: 'pending' }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('tài khoản active → cho đi tiếp', () => {
    const res = mockRes(); const next = jest.fn();
    requireAuth(reqOf({ role: 'student', status: 'active' }), res, next);
    expect(next).toHaveBeenCalled();
  });

  it('sinh viên truy cập route của giảng viên → 403 (chặn leo thang đặc quyền)', () => {
    const res = mockRes(); const next = jest.fn();
    requireRole('teacher')(reqOf({ role: 'student', status: 'active' }), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('đúng vai trò → cho đi tiếp; nhiều vai trò được phép', () => {
    const res = mockRes(); const next = jest.fn();
    requireRole('teacher', 'admin')(reqOf({ role: 'admin', status: 'active' }), res, next);
    expect(next).toHaveBeenCalled();
  });
});
