const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable } = require('stream');
const { env } = require('../config/env');

// Stored names are generated here (never from user input), which also makes path traversal impossible.
const SAFE_NAME = /^[a-f0-9]{48}\.(jpg|png|webp|pdf|heic)$/;
const newName = (ext) => `${crypto.randomBytes(24).toString('hex')}.${ext}`;
const safe = (name) => { if (!SAFE_NAME.test(name)) throw new Error('Unsafe file name'); return name; };

/** Files on this server's disk, OUTSIDE any publicly served folder. Needs a persistent disk in production. */
const disk = {
  async save(buffer, ext) {
    await fs.promises.mkdir(env.uploadDir, { recursive: true });
    const name = newName(ext);
    await fs.promises.writeFile(path.join(env.uploadDir, name), buffer, { flag: 'wx', mode: 0o600 });
    return name;
  },
  async open(name) { const p = path.join(env.uploadDir, safe(name)); await fs.promises.access(p); return fs.createReadStream(p); },
  remove: (name) => fs.promises.unlink(path.join(env.uploadDir, safe(name))).catch(() => {}),
};

/** Files inside MongoDB: they survive redeploys on any host and are covered by your database backups. */
const database = {
  async save(buffer, ext) { const name = newName(ext); await require('../models/FileBlob').create({ name, data: buffer }); return name; },
  async open(name) { const doc = await require('../models/FileBlob').findOne({ name: safe(name) }); if (!doc) throw new Error('missing'); return Readable.from([doc.data]); },
  remove: (name) => require('../models/FileBlob').deleteOne({ name: safe(name) }).catch(() => {}),
};

// To move to S3 / R2 / B2 later, add a third driver with these same three functions.
const driver = () => (env.storageDriver === 'database' ? database : disk);
module.exports = { save: (b, e) => driver().save(b, e), open: (n) => driver().open(n), remove: (n) => driver().remove(n) };
