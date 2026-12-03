const fs = require('fs');
const path = require('path');

// Thư mục gốc chứa tệp tải lên (được phục vụ tĩnh qua /uploads/...)
const UPLOADS_ROOT = path.join(__dirname, '..', 'public', 'uploads');

/*
 * Xóa một tệp cục bộ dựa trên URL lưu trong CSDL, ví dụ "/uploads/lectures/123-a.pdf".
 * - Chỉ xử lý URL nằm trong thư mục con được chỉ định (subDir), bỏ qua link ngoài (https://...).
 * - Chỉ lấy tên tệp (basename) và kiểm tra đường dẫn vẫn nằm trong thư mục đó,
 *   tránh trường hợp URL bị sửa thành "../../index.js".
 * - Lỗi khi xóa (tệp không tồn tại, đang bị khóa...) chỉ ghi log, không làm hỏng request.
 */
async function removeLocalUpload(fileUrl, subDir) {
  if (!fileUrl || typeof fileUrl !== 'string') return false;

  const prefix = `/uploads/${subDir}/`;
  const cleanUrl = fileUrl.split('?')[0].split('#')[0];
  if (!cleanUrl.startsWith(prefix)) return false;

  const fileName = path.basename(decodeURIComponent(cleanUrl.slice(prefix.length)));
  if (!fileName || fileName === '.' || fileName === '..') return false;

  const baseDir = path.join(UPLOADS_ROOT, subDir);
  const filePath = path.resolve(baseDir, fileName);
  if (path.dirname(filePath) !== path.resolve(baseDir)) return false;

  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`[fileCleanup] Không xóa được tệp ${filePath}:`, error.message);
    }
    return false;
  }
}

/*
 * Xóa các tệp multer vừa ghi xuống đĩa trong request hiện tại (req.file / req.files).
 */
function discardRequestUploads(req) {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    Object.values(req.files).forEach((list) => {
      if (Array.isArray(list)) files.push(...list);
    });
  }

  files
    .filter((f) => f && f.path)
    .forEach((f) => {
      fs.promises.unlink(f.path).catch((error) => {
        if (error.code !== 'ENOENT') {
          console.error(`[fileCleanup] Không xóa được tệp tạm ${f.path}:`, error.message);
        }
      });
    });
}

/*
 * Bọc middleware multer (diskStorage): nếu request kết thúc với mã lỗi (>= 400),
 * ví dụ dữ liệu không hợp lệ (422), không tìm thấy lớp (404) hoặc lỗi máy chủ (500),
 * thì tệp vừa tải lên không được lưu vào CSDL -> xóa luôn để không bị mồ côi.
 */
function withUploadCleanup(multerHandler) {
  return function uploadWithCleanup(req, res, next) {
    res.on('finish', () => {
      if (res.statusCode >= 400) {
        discardRequestUploads(req);
      }
    });
    return multerHandler(req, res, next);
  };
}

module.exports = {
  UPLOADS_ROOT,
  removeLocalUpload,
  discardRequestUploads,
  withUploadCleanup,
};
