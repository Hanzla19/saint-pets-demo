const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { requireAdmin } = require('../middleware/auth');
const auth = require('../controllers/authController');
const pub = require('../controllers/publicController');
const cfg = require('../controllers/adminConfigController');
const reg = require('../controllers/registrationController');
const adm = require('../controllers/adminController');
const asst = require('../controllers/assistanceController');
const renew = require('../controllers/renewalController');
const upload = require('../middleware/upload');

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

router.get('/health', (req, res) => res.json({ ok: true }));

// Public (no PII is ever returned here)
router.get('/public/settings', pub.getSettings);
router.get('/public/plans', pub.getPlans);
router.get('/public/member-count', pub.getMemberCount);
router.post('/public/quote', pub.getQuote);
router.post('/public/register', registerLimiter, reg.register);
router.get('/public/registration-status', reg.registrationStatus);
// Assistance requests: strict limit (this endpoint takes a Member ID, so guessing must be impractical) + validated uploads.
const assistanceLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: Number(process.env.ASSISTANCE_RATE_LIMIT) || 12, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please try again later or contact our support team.' } });
router.post('/public/assistance', assistanceLimiter, upload, asst.submit);
router.get('/public/renewal/:token', renew.info);
router.post('/public/renewal/:token', registerLimiter, renew.start);

// Admin auth (there is intentionally NO signup route; the owner is created via `npm run seed`)
router.post('/admin/auth/login', loginLimiter, auth.login);
router.post('/admin/auth/logout', auth.logout);
router.get('/admin/auth/me', requireAdmin, auth.me);

// Admin config
router.use('/admin', requireAdmin);
router.get('/admin/settings', cfg.getSettings);
router.put('/admin/settings', cfg.updateSettings);
router.get('/admin/plans', cfg.listPlans);
router.put('/admin/plans/:id', cfg.updatePlan);
router.get('/admin/discounts', cfg.listDiscounts);
router.post('/admin/discounts', cfg.createDiscount);
router.put('/admin/discounts/:id', cfg.updateDiscount);
router.get('/admin/discounts/applied', adm.appliedDiscounts);

router.get('/admin/stats', adm.stats);
router.get('/admin/members', adm.listMembers);
router.get('/admin/members/export', adm.exportMembers);
router.get('/admin/members/:id', adm.getMember);
router.put('/admin/members/:id', adm.updateMember);
router.get('/admin/pets', adm.listPets);
router.put('/admin/pets/:id', adm.updatePet);
router.delete('/admin/pets/:id', adm.deletePet);
router.get('/admin/memberships', adm.listMemberships);
router.post('/admin/memberships/expire-overdue', adm.runExpiry);
router.patch('/admin/memberships/:id', adm.updateMembership);
router.get('/admin/payments', adm.listPayments);
router.get('/admin/assistance', asst.list);
router.get('/admin/assistance/:id', asst.detail);
router.put('/admin/assistance/:id', asst.update);
router.patch('/admin/assistance/:id/status', asst.setStatus);
router.post('/admin/assistance/:id/notes', asst.addNote);
router.get('/admin/documents/:id', asst.downloadDocument);
router.post('/admin/memberships/:id/renewal-link', renew.createLink);
router.get('/admin/qr/info', adm.qrInfo);
router.get('/admin/qr', adm.qrImage);
router.get('/admin/audit', adm.auditList);
router.put('/admin/auth/password', adm.changePassword);

module.exports = router;
