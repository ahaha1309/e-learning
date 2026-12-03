const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { withUploadCleanup } = require('../helper/fileCleanup');

const uploadsDir = path.join(__dirname, '..', 'public', 'uploads', 'lectures');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, uploadsDir);
  },
  filename(req, file, callback) {
    const timestamp = Date.now();
    const safeBaseName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '-');
    callback(null, `${timestamp}-${safeBaseName}`);
  },
});

const allowedMimeTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'video/mp4',
  'video/webm',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-zip',
]);

const allowedExtensions = new Set([
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.mp4', '.webm',
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.txt', '.zip',
]);

const INVALID_TYPE_MESSAGE = 'Loại tệp không được hỗ trợ. Chỉ chấp nhận PDF, DOC/DOCX, PPT/PPTX, MP4/WEBM, ảnh (JPG, PNG, WEBP, GIF), TXT, ZIP.';

// Kiểm tra cả phần mở rộng lẫn MIME. Một số trình duyệt gửi MIME chung
// (application/octet-stream) cho tệp hợp lệ nên chấp nhận khi phần mở rộng đúng.
function lectureFileFilter(req, file, callback) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mimeOk = allowedMimeTypes.has(file.mimetype) || file.mimetype === 'application/octet-stream';
  if (allowedExtensions.has(ext) && mimeOk) {
    return callback(null, true);
  }
  // Không ném lỗi (sẽ thành trang 500): bỏ qua tệp và để controller báo lại trên form.
  req.fileValidationError = INVALID_TYPE_MESSAGE;
  return callback(null, false);
}

const multerSingle = multer({
  storage,
  fileFilter: lectureFileFilter,
  limits: { fileSize: 200 * 1024 * 1024 },
}).single('assetFile');

function handleLectureUpload(req, res, next) {
  multerSingle(req, res, (error) => {
    if (error) {
      req.fileValidationError = error.code === 'LIMIT_FILE_SIZE'
        ? 'Tệp vượt quá dung lượng tối đa 200MB.'
        : 'Không tải được tệp lên. Vui lòng thử lại.';
    }
    return next();
  });
}

const uploadLectureAsset = withUploadCleanup(handleLectureUpload);

module.exports = { uploadLectureAsset };
