const AuditLog = require('../models/AuditLog');

async function audit(req, action, entityType, entityId, before, after) {
  try {
    await AuditLog.create({ admin: req.admin?._id, action, entityType, entityId: String(entityId || ''), before, after, ip: req.ip });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}
module.exports = audit;
