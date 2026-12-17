#!/usr/bin/env node
// Local validation for Desty's News public content. Uses only Node built-ins.
import { readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BYTES = 256 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const ID_RE = /^[a-z0-9-]{1,64}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const IMAGE_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg', '.gif']);
const VIDEO_EXT = new Set(['.mp4', '.webm']);
const errors = [];

function fail(file, message) {
  errors.push(`${file}: ${message}`);
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isIsoUtc(value) {
  return typeof value === 'string' && UTC_RE.test(value) && !Number.isNaN(Date.parse(value));
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function normalizeText(value, { multiline = false } = {}) {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\r\n?/g, '\n').trim();
  const disallowed = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/;
  if (disallowed.test(text)) return null;
  return text;
}

function length(value) {
  return Array.from(value).length;
}

function readJson(file) {
  const full = resolve(root, file);
  let raw;
  try {
    const stat = statSync(full);
    if (stat.size > MAX_BYTES) {
      fail(file, `file is ${stat.size} bytes; limit is ${MAX_BYTES}`);
      return null;
    }
    raw = readFileSync(full);
  } catch (error) {
    fail(file, `cannot read file (${error.code ?? error.message})`);
    return null;
  }
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch (error) {
    fail(file, `invalid JSON (${error.message})`);
    return null;
  }
}

function validMediaRef(file, label, value, allowedExt) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 500) {
    fail(file, `${label} must be a string of 1–500 characters`);
    return null;
  }
  if (/[\u0000-\u001f\u007f\s]/.test(value)) {
    fail(file, `${label} must not contain whitespace or control characters`);
    return null;
  }
  if (/^https:\/\//i.test(value)) {
    let url;
    try {
      url = new URL(value);
    } catch {
      fail(file, `${label} is not a valid URL`);
      return null;
    }
    if (!allowedExt.has(extname(url.pathname).toLowerCase())) {
      fail(file, `${label} URL must end in ${[...allowedExt].join(', ')}`);
      return null;
    }
    return { relative: false };
  }
  if (value.startsWith('/') || value.includes('://') || value.includes('\\')) {
    fail(file, `${label} must be an https:// URL or a relative repository path`);
    return null;
  }
  const parts = value.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) {
    fail(file, `${label} relative path must not contain empty, "." or ".." segments`);
    return null;
  }
  if (!allowedExt.has(extname(value).toLowerCase())) {
    fail(file, `${label} must end in ${[...allowedExt].join(', ')}`);
    return null;
  }
  const full = resolve(root, value);
  if (!full.startsWith(root + '/') && !full.startsWith(root + '\\')) {
    fail(file, `${label} resolves outside the repository`);
    return null;
  }
  let stat;
  try {
    stat = statSync(full);
  } catch {
    fail(file, `${label} references missing file "${value}"`);
    return null;
  }
  if (!stat.isFile()) {
    fail(file, `${label} must reference a file`);
    return null;
  }
  const limit = allowedExt === VIDEO_EXT ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (stat.size > limit) {
    fail(file, `${label} file is ${stat.size} bytes; limit is ${limit}`);
    return null;
  }
  return { relative: true, full, ext: extname(value).toLowerCase() };
}

function hasImageMagic(full, ext) {
  const bytes = readFileSync(full);
  if (ext === '.png') {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === '.gif') {
    const head = bytes.subarray(0, 6).toString('ascii');
    return head === 'GIF87a' || head === 'GIF89a';
  }
  if (ext === '.webp') {
    return bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

function validateFeed() {
  const file = 'feed.json';
  const doc = readJson(file);
  if (doc === null) return;
  if (!isRecord(doc)) return fail(file, 'root must be an object');
  if (doc.schemaVersion !== 1) fail(file, 'schemaVersion must be integer 1');
  if (!isIsoUtc(doc.updatedAt)) fail(file, 'updatedAt must be an ISO 8601 UTC timestamp ending in Z');
  if (!Array.isArray(doc.items)) return fail(file, 'items must be an array');
  if (doc.items.length > 50) fail(file, `items must contain 0–50 entries (found ${doc.items.length})`);
  const seenIds = new Set();
  doc.items.forEach((item, index) => {
    const at = `items[${index}]`;
    if (!isRecord(item)) return fail(file, `${at} must be an object`);
    if (typeof item.id !== 'string' || !ID_RE.test(item.id)) {
      fail(file, `${at}.id must match ${ID_RE}`);
    } else if (seenIds.has(item.id)) {
      fail(file, `${at}.id "${item.id}" is duplicated`);
    } else {
      seenIds.add(item.id);
    }
    if (!isCalendarDate(item.date)) fail(file, `${at}.date must be a valid YYYY-MM-DD date`);
    for (const [field, max, required] of [
      ['category', 32, true],
      ['title', 120, true],
      ['body', 500, true],
    ]) {
      const value = item[field];
      const text = normalizeText(value, { multiline: field === 'body' });
      if (text === null) {
        if (!(field === 'body' && typeof value === 'string' && value.includes('\n'))) {
          fail(file, `${at}.${field} must be plain text without control characters`);
          continue;
        }
      }
      if (text !== null) {
        if (required && text.length === 0) fail(file, `${at}.${field} must not be empty`);
        if (length(text) > max) fail(file, `${at}.${field} exceeds ${max} characters`);
      }
    }
    if ('image' in item && item.image !== undefined) {
      const media = validMediaRef(file, `${at}.image`, item.image, IMAGE_EXT);
      if (media?.relative && !hasImageMagic(media.full, media.ext)) {
        fail(file, `${at}.image file content does not match ${media.ext}`);
      }
    }
    if ('video' in item && item.video !== undefined) {
      validMediaRef(file, `${at}.video`, item.video, VIDEO_EXT);
    }
  });
}

function validateDoughcon() {
  const file = 'doughcon.json';
  const doc = readJson(file);
  if (doc === null) return;
  if (!isRecord(doc)) return fail(file, 'root must be an object');
  if (doc.schemaVersion !== 1) fail(file, 'schemaVersion must be integer 1');
  if (!isIsoUtc(doc.updatedAt)) fail(file, 'updatedAt must be an ISO 8601 UTC timestamp ending in Z');
  if (!isCalendarDate(doc.asOf)) fail(file, 'asOf must be a valid YYYY-MM-DD date');
  const value = normalizeText(doc.value);
  if (value === null || value.length === 0) fail(file, 'value must be 1–40 single-line plain-text characters');
  else if (length(value) > 40) fail(file, 'value exceeds 40 characters');
  if ('label' in doc && doc.label !== undefined) {
    const label = normalizeText(doc.label);
    if (label === null) fail(file, 'label must be single-line plain text');
    else if (length(label) > 40) fail(file, 'label exceeds 40 characters');
  }
  if ('note' in doc && doc.note !== undefined) {
    const note = normalizeText(doc.note, { multiline: true });
    if (note === null) fail(file, 'note must be plain text');
    else if (length(note) > 200) fail(file, 'note exceeds 200 characters');
  }
}

validateFeed();
validateDoughcon();
if (errors.length > 0) {
  console.error(`Validation failed (${errors.length}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log('Validation passed: feed.json and doughcon.json are schema-valid, within limits and media references resolve.');
