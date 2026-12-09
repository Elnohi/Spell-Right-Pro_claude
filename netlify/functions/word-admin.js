// netlify/functions/word-admin.js
// SpellRightPro — Admin Word Approval Function
//
// Contract:
//   GET  /.netlify/functions/word-admin?action=list&token=ADMIN_TOKEN
//        → returns all pending word submissions
//   POST /.netlify/functions/word-admin
//        Body: { action: "approve"|"reject", docId: "...", words: [...], token: "..." }
//        → approve: adds words to oetConfig/wordList, marks submission approved
//        → reject: marks submission rejected

const admin = require('firebase-admin');

// Firestore via the Admin SDK (service account) — the security rules deny all
// API-key access to oetConfig and wordSubmissions.
let db;
function getDb() {
  if (db) return db;
  if (!admin.apps.length) {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }
  db = admin.firestore();
  return db;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json'
};

function authError() {
  return { statusCode: 401, headers: cors, body: JSON.stringify({ error: 'Unauthorized' }) };
}

exports.handler = async function(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: cors };

  const adminToken = process.env.ADMIN_TOKEN;

  if (!process.env.FIREBASE_SERVICE_ACCOUNT || !adminToken) {
    return { statusCode: 500, headers: cors, body: JSON.stringify({ error: 'Service not configured' }) };
  }

  // ── GET: list pending submissions ──
  if (event.httpMethod === 'GET') {
    const token = event.queryStringParameters?.token;
    if (token !== adminToken) return authError();

    try {
      const snap = await getDb().collection('wordSubmissions').where('status', '==', 'pending').limit(50).get();
      const docs = snap.docs.map(d => {
        const f = d.data();
        return {
          id: d.id,
          userId:      f.userId,
          listName:    f.listName,
          words:       f.words || [],
          originals:   f.originals || [],
          status:      f.status,
          submittedAt: f.submittedAt,
          count:       f.count
        };
      });

      return { statusCode: 200, headers: cors, body: JSON.stringify({ submissions: docs }) };

    } catch (e) {
      return { statusCode: 500, headers: cors, body: JSON.stringify({ error: e.message }) };
    }
  }

  // ── POST: approve or reject ──
  if (event.httpMethod === 'POST') {
    let body;
    try { body = JSON.parse(event.body || '{}'); }
    catch (e) { return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'Invalid JSON' }) }; }

    if (body.token !== adminToken) return authError();

    const { action, docId, words } = body;
    if (!docId) return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'Missing docId' }) };

    // ── Approve: add words to OET list ──
    if (action === 'approve' && Array.isArray(words) && words.length > 0) {
      try {
        const firestore = getDb();
        const listRef = firestore.collection('oetConfig').doc('wordList');

        // 1. Get existing OET word list
        const listSnap = await listRef.get();
        const existingWords = listSnap.exists ? (listSnap.data().words || []) : [];

        // 2. Merge — deduplicate
        const merged = [...new Set([...existingWords, ...words.map(w => w.toLowerCase().trim())])];

        // 3. Update Firestore OET word list
        await listRef.set({
          words: merged,
          lastUpdated: new Date().toISOString(),
          count: merged.length
        }, { merge: true });

        // 4. Mark submission as approved
        await firestore.collection('wordSubmissions').doc(docId).set({
          status: 'approved',
          approvedAt: new Date().toISOString()
        }, { merge: true });

        return {
          statusCode: 200,
          headers: cors,
          body: JSON.stringify({ success: true, added: words.length, total: merged.length })
        };

      } catch (e) {
        return { statusCode: 500, headers: cors, body: JSON.stringify({ error: e.message }) };
      }
    }

    // ── Reject ──
    if (action === 'reject') {
      try {
        await getDb().collection('wordSubmissions').doc(docId).set({
          status: 'rejected',
          rejectedAt: new Date().toISOString()
        }, { merge: true });
        return { statusCode: 200, headers: cors, body: JSON.stringify({ success: true }) };
      } catch (e) {
        return { statusCode: 500, headers: cors, body: JSON.stringify({ error: e.message }) };
      }
    }

    return { statusCode: 400, headers: cors, body: JSON.stringify({ error: 'Invalid action' }) };
  }

  return { statusCode: 405, headers: cors, body: JSON.stringify({ error: 'Method not allowed' }) };
};
