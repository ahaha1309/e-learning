// Kiểm thử sinh mã điểm danh (models/AttendanceSession.js → generateNewCode)
const AttendanceSession = require('../../models/AttendanceSession');
const mongoose = require('mongoose');

const newSession = (method) => new AttendanceSession({
  classroom: new mongoose.Types.ObjectId(), teacher: new mongoose.Types.ObjectId(), method,
});

describe('AttendanceSession.generateNewCode', () => {
  it('hình thức mã số: sinh mã 6 chữ số, hết hạn sau ~15 giây', () => {
    const s = newSession('code'); const t0 = Date.now();
    const code = s.generateNewCode();
    expect(code).toMatch(/^\d{6}$/);
    const ttl = s.expiresAt.getTime() - t0;
    expect(ttl).toBeGreaterThanOrEqual(14000); expect(ttl).toBeLessThanOrEqual(16000);
  });

  it('hình thức QR: sinh token ngẫu nhiên 32 ký tự hex, hết hạn sau ~30 giây', () => {
    const s = newSession('qr'); const t0 = Date.now();
    const token = s.generateNewCode();
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    const ttl = s.expiresAt.getTime() - t0;
    expect(ttl).toBeGreaterThanOrEqual(29000); expect(ttl).toBeLessThanOrEqual(31000);
  });

  it('mỗi lần sinh lại cho mã khác (mã thay đổi liên tục)', () => {
    const s = newSession('qr');
    const a = s.generateNewCode(); const b = s.generateNewCode();
    expect(a).not.toEqual(b);
  });
});
