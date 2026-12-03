const SystemSetting = require('../models/SystemSetting');

/*
 * Đọc cấu hình hệ thống do Admin lưu (collection "systemsettings") để các phân hệ
 * khác áp dụng cho các yêu cầu tiếp theo. Có bộ nhớ đệm ngắn (10 giây) để không
 * truy vấn CSDL ở mọi yêu cầu; cấu hình mới có hiệu lực sau tối đa 10 giây.
 */
const CACHE_MS = 10 * 1000;
let cache = { at: 0, values: null };

async function getSettings() {
  if (cache.values && Date.now() - cache.at < CACHE_MS) return cache.values;
  const rows = await SystemSetting.find({}).lean();
  const values = {};
  rows.forEach((row) => { values[row.key] = row.value; });
  cache = { at: Date.now(), values };
  return values;
}

function clearSettingsCache() {
  cache = { at: 0, values: null };
}

/*
 * Kiểm tra mật khẩu theo chính sách Admin cấu hình
 * (độ dài tối thiểu, bắt buộc chữ hoa, bắt buộc ký tự đặc biệt).
 * Trả về thông báo lỗi hoặc null nếu hợp lệ.
 */
async function checkPasswordPolicy(password) {
  const s = await getSettings();
  const value = String(password || '');
  const minLength = Number(s.passwordMinLength) || 0;
  if (minLength && value.length < minLength) {
    return `Mật khẩu phải có ít nhất ${minLength} ký tự.`;
  }
  if (s.passwordRequireUppercase === true && !/[A-Z]/.test(value)) {
    return 'Mật khẩu phải có ít nhất một chữ hoa.';
  }
  if (s.passwordRequireSpecialChar === true && !/[^A-Za-z0-9]/.test(value)) {
    return 'Mật khẩu phải có ít nhất một ký tự đặc biệt.';
  }
  return null;
}

/*
 * Chế độ bảo trì: khi Admin bật, người dùng không phải Admin nhận trang thông báo bảo trì.
 * Cổng quản trị, đăng nhập, đăng xuất và tài nguyên tĩnh vẫn hoạt động.
 */
const MAINTENANCE_ALLOWED = ['/admin', '/auth/login', '/auth/logout', '/auth/refresh', '/api/health'];

async function maintenanceMiddleware(req, res, next) {
  try {
    const s = await getSettings();
    if (s.maintenanceMode !== true) return next();
    if (req.user && req.user.role === 'admin') return next();
    if (MAINTENANCE_ALLOWED.some((p) => req.path === p || req.path.startsWith(p + '/'))) return next();
    const message = s.maintenanceMessage || 'Hệ thống đang bảo trì. Vui lòng quay lại sau.';
    if (req.xhr || (req.headers.accept || '').includes('application/json')) {
      return res.status(503).json({ error: message });
    }
    return res.status(503).render('errors/maintenance', { title: 'Đang bảo trì', message });
  } catch (error) {
    return next();
  }
}

module.exports = {
  getSettings,
  clearSettingsCache,
  checkPasswordPolicy,
  maintenanceMiddleware,
};
