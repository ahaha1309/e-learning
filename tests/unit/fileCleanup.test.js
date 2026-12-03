// Kiểm thử dọn tệp tải lên (helper/fileCleanup.js)
const fs = require('fs');
const path = require('path');
const { removeLocalUpload, UPLOADS_ROOT } = require('../../helper/fileCleanup');

describe('removeLocalUpload', () => {
  const dir = path.join(UPLOADS_ROOT, 'lectures');
  const name = `__jest_test_${Date.now()}.txt`;
  beforeAll(() => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), 'x'); });

  it('xóa đúng tệp cũ trong uploads/lectures khi tệp bị thay thế', async () => {
    expect(await removeLocalUpload(`/uploads/lectures/${name}`, 'lectures')).toBe(true);
    expect(fs.existsSync(path.join(dir, name))).toBe(false);
  });

  it('bỏ qua liên kết ngoài (YouTube, https://...)', async () => {
    expect(await removeLocalUpload('https://www.youtube.com/watch?v=abc', 'lectures')).toBe(false);
  });

  it('chặn đường dẫn vượt thư mục (../../index.js) — không xóa tệp ngoài uploads', async () => {
    const res = await removeLocalUpload('/uploads/lectures/../../../index.js', 'lectures');
    expect(fs.existsSync(path.join(__dirname, '..', '..', 'index.js'))).toBe(true);
    expect(res).toBe(false);
  });

  it('tệp không tồn tại → trả false, không ném lỗi', async () => {
    await expect(removeLocalUpload('/uploads/lectures/khong_ton_tai.pdf', 'lectures')).resolves.toBe(false);
  });
});
