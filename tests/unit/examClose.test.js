const { isExamClosed, capDeadlineByExamEnd } = require('../../services/examIntegrity.service');

describe('Ràng buộc đóng đề theo endTime', () => {
  const now = new Date('2026-11-24T10:00:00Z');

  describe('isExamClosed', () => {
    it('không có endTime thì đề luôn mở', () => {
      expect(isExamClosed({ endTime: null }, now)).toBe(false);
    });

    it('chưa tới endTime thì đề còn mở', () => {
      expect(isExamClosed({ endTime: new Date('2026-11-24T11:00:00Z') }, now)).toBe(false);
    });

    it('đã qua endTime thì đề đóng', () => {
      expect(isExamClosed({ endTime: new Date('2026-11-24T09:59:59Z') }, now)).toBe(true);
    });
  });

  describe('capDeadlineByExamEnd', () => {
    it('hạn theo thời lượng vượt endTime thì lấy endTime', () => {
      const byDuration = new Date('2026-11-24T11:00:00Z');
      const end = new Date('2026-11-24T10:30:00Z');
      expect(capDeadlineByExamEnd(byDuration, end).toISOString()).toBe(end.toISOString());
    });

    it('hạn theo thời lượng sớm hơn endTime thì giữ nguyên', () => {
      const byDuration = new Date('2026-11-24T10:30:00Z');
      const end = new Date('2026-11-24T11:00:00Z');
      expect(capDeadlineByExamEnd(byDuration, end)).toBe(byDuration);
    });

    it('đề không giới hạn thời lượng nhưng có endTime thì hạn là endTime', () => {
      const end = new Date('2026-11-24T11:00:00Z');
      expect(capDeadlineByExamEnd(null, end).toISOString()).toBe(end.toISOString());
    });
  });
});
