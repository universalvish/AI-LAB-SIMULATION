import fs from 'node:fs';

const required = ['FIREBASE_API_KEY', 'FIREBASE_PROJECT_ID', 'FIREBASE_APP_ID'];
const missing = required.filter(name => !process.env[name]);

if (missing.length > 0) {
  console.error(`Missing Firebase configuration: ${missing.join(', ')}`);
  process.exit(1);
}

const projectId = process.env.FIREBASE_PROJECT_ID;
const config = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  appId: process.env.FIREBASE_APP_ID,
  firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || ''
};

fs.writeFileSync(
  'firebase-applet-config.json',
  `${JSON.stringify(config, null, 2)}\n`,
  { encoding: 'utf8', flag: 'w' }
);
