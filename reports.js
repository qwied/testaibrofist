// ============ ЖАЛОБЫ НА ИГРОКОВ ============
/* Идеи «Report player», «Complaint button» и «in-game cheater reporting»
   из messages.txt: игрок отправляет жалобу прямо из профиля или из
   списка игроков (Tab), владелец смотрит последние жалобы в своей
   панели настроек. Жалобы копятся в data/reports.json, владелец может
   пометить жалобу разобранной — обработанные исчезают из списка. */
'use strict';

const fs = require('fs');
const path = require('path');

/* Причины — ровно как в окне «Report about user» (фото-референс):
   cheating/content/stealing/profanity/spam/doxx/admin/other. */
const REASONS = ['cheating', 'content', 'stealing', 'profanity', 'spam', 'doxx', 'admin', 'other'];
const MAX_TEXT = 200;

function fileOf() { return path.join(__dirname, 'data', 'reports.json'); }

function load() {
  try { return JSON.parse(fs.readFileSync(fileOf(), 'utf8')) || []; }
  catch (e) { return []; }
}
function save(list) {
  try {
    fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
    fs.writeFileSync(fileOf(), JSON.stringify(list.slice(-500)));
  } catch (e) {}
}

function register(app, acc) {
  const { currentUser, isOwner } = acc;

  // не чаще раза в 5 минут с одного аккаунта — чтобы кнопкой не спамили
  const lastSend = Object.create(null);

  app.post('/report', (req, res) => {
    const u = currentUser(req);
    if (!u) return res.json({ status: 'error', message: 'Sign in first' });
    const name = String(req.body.name || '').trim().slice(0, 40);
    const reason = String(req.body.reason || '');
    const text = String(req.body.text || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TEXT);
    if (!name || REASONS.indexOf(reason) === -1) return res.json({ status: 'error', message: 'Pick who to report and why' });
    if (name.toLowerCase() === String(u.name).toLowerCase()) return res.json({ status: 'error', message: 'You cannot report yourself' });
    const now = Date.now();
    if (lastSend[u.name] && now - lastSend[u.name] < 5 * 60 * 1000) {
      return res.json({ status: 'error', message: 'You have already sent a report recently' });
    }
    lastSend[u.name] = now;
    const list = load();
    list.push({ from: u.name, name: name, reason: reason, text: text, at: now, open: true });
    save(list);
    res.json({ status: 'success' });
  });

  app.get('/owner/reports', (req, res) => {
    const u = currentUser(req);
    if (!isOwner(u)) return res.json({ status: 'error', message: 'Owner only' });
    const list = load().filter(r => r.open).slice(-50).reverse();
    res.json({ status: 'success', list: list });
  });

  app.post('/owner/reports/close', (req, res) => {
    const u = currentUser(req);
    if (!isOwner(u)) return res.json({ status: 'error', message: 'Owner only' });
    const at = Number(req.body.at);
    const list = load();
    let n = 0;
    for (const r of list) {
      if (r.at === at && r.open) { r.open = false; n++; }
    }
    if (n) save(list);
    res.json({ status: 'success', closed: n });
  });

}

module.exports = { register, REASONS, reload: () => {} };
