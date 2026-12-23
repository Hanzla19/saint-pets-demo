const { z } = require('zod');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const paging = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };
const pageMeta = (total, page, limit) => ({ total, page, pages: Math.max(1, Math.ceil(total / limit)) });

module.exports = { escapeRegex, paging, pageMeta };
