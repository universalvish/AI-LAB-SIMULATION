import fs from 'node:fs';

const required = ['FIREBASE_API_KEY', 'FIREBASE_PROJECT_ID', 'FIREBASE_APP_ID'];
const placeholders = new Set([
  'YOUR_FIREBASE_WEB_API_KEY',
  'your-firebase-project-id',
  '1:000000000000:web:0000000000000000000000'
]);
const values = Object.fromEntries(
  required.map(name => [name, process.env[name]?.trim()])
);
const missing = required.filter(name => !values[name] || placeholders.has(values[name]));

if (missing.length > 0) {
  console.error(
    `Missing or placeholder Firebase configuration: ${missing.join(', ')}. ` +
    'Use the real values from Firebase Console > Project settings > General > Your apps.'
  );
  process.exit(1);
}

const projectId = values.FIREBASE_PROJECT_ID;
const config = {
  apiKey: values.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  appId: values.FIREBASE_APP_ID,
  firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
};

fs.writeFileSync(
  'firebase-applet-config.json',
  `${JSON.stringify(config, null, 2)}\n`,
  { encoding: 'utf8', flag: 'w' }
);
