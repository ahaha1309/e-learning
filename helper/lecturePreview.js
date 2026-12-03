const path = require('path');

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function fileExtension(url) {
  return path.extname(String(url).split('?')[0].split('#')[0]).toLowerCase();
}

function isLocalUrl(url) {
  return !url.startsWith('http://') && !url.startsWith('https://');
}

function buildPreviewModel(lecture) {
  const resourceUrl = lecture.resourceUrl || '';
  const resourceType = lecture.resourceType || 'text';

  if (!resourceUrl) {
    return {
      mode: 'empty',
      resourceUrl,
      resourceType,
    };
  }

  const ext = fileExtension(resourceUrl);

  if (resourceType === 'image' || (isLocalUrl(resourceUrl) && IMAGE_EXTENSIONS.has(ext))) {
    return {
      mode: 'image',
      resourceUrl,
      resourceType,
    };
  }

  if (resourceType === 'video') {
    return {
      mode: 'video',
      resourceUrl,
      resourceType,
    };
  }

  if (resourceType === 'pdf') {
    return {
      mode: 'pdf',
      resourceUrl,
      resourceType,
    };
  }

  if (resourceType === 'ppt' || resourceType === 'document') {
    // Office Online only works with publicly accessible URLs.
    // Local / uploaded files (relative paths) must be downloaded instead.
    if (isLocalUrl(resourceUrl)) {
      // Chỉ DOCX hiển thị được bằng mammoth; các tệp còn lại (ZIP, DOC, PPT...) cho tải về
      return {
        mode: ext === '.docx' ? 'download' : 'file',
        resourceUrl,
        resourceType,
      };
    }
    return {
      mode: 'office',
      resourceUrl,
      resourceType,
      officeUrl: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(resourceUrl)}`,
    };
  }

  if (resourceType === 'link') {
    return {
      mode: 'office',
      resourceUrl,
      resourceType,
      officeUrl: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(resourceUrl)}`,
    };
  }

  return {
    mode: 'text',
    resourceUrl,
    resourceType,
  };
}

module.exports = {
  buildPreviewModel,
};