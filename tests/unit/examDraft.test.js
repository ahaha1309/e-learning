const { sanitizeDraftAnswers } = require('../../services/examIntegrity.service');

const QID = '0123456789abcdef01234567';
const OPT = 'aaaaaaaaaaaaaaaaaaaaaaaa';

describe('examIntegrity.service sanitizeDraftAnswers (tự lưu bài thi)', () => {
  it('giữ đáp án trắc nghiệm một lựa chọn và tự luận', () => {
    expect(sanitizeDraftAnswers({ ['q_' + QID]: OPT })).toEqual({ ['q_' + QID]: OPT });
    expect(sanitizeDraftAnswers({ ['q_' + QID]: 'Bài làm tự luận' })).toEqual({ ['q_' + QID]: 'Bài làm tự luận' });
  });

  it('chỉ giữ mã phương án hợp lệ trong câu nhiều lựa chọn', () => {
    expect(sanitizeDraftAnswers({ ['q_' + QID]: [OPT, 'x', 5] })).toEqual({ ['q_' + QID]: [OPT] });
  });

  it('bỏ khóa không đúng dạng q_<ObjectId>', () => {
    expect(sanitizeDraftAnswers({ submissionId: '1', q_abc: 'x', ['q_' + QID]: OPT })).toEqual({ ['q_' + QID]: OPT });
  });

  it('cắt câu trả lời tự luận quá dài', () => {
    const out = sanitizeDraftAnswers({ ['q_' + QID]: 'a'.repeat(30000) });
    expect(out['q_' + QID]).toHaveLength(20000);
  });

  it('trả về rỗng với dữ liệu không phải object', () => {
    expect(sanitizeDraftAnswers(null)).toEqual({});
    expect(sanitizeDraftAnswers('abc')).toEqual({});
    expect(sanitizeDraftAnswers([1, 2])).toEqual({});
  });
});
