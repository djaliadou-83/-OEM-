import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

declare const __OEM_CFG_KEY__: number[];
declare const __OEM_CFG_DATA__: number[];

interface RuntimeFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
}

function resolveClientConfig(): RuntimeFirebaseConfig {
  const bytes = new Uint8Array(
    __OEM_CFG_DATA__.map((byte, idx) => byte ^ __OEM_CFG_KEY__[idx % __OEM_CFG_KEY__.length])
  );
  return JSON.parse(new TextDecoder().decode(bytes)) as RuntimeFirebaseConfig;
}

const runtimeConfig = resolveClientConfig();
const app = initializeApp({
  apiKey: runtimeConfig.apiKey,
  authDomain: runtimeConfig.authDomain,
  projectId: runtimeConfig.projectId,
  storageBucket: runtimeConfig.storageBucket,
  messagingSenderId: runtimeConfig.messagingSenderId,
  appId: runtimeConfig.appId,
});

export const db = getFirestore(app, runtimeConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const BOOTSTRAPPED_ADMIN_EMAIL = 'djaliadou@gmail.com';

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (import.meta.env.DEV && error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase Firestore hors ligne. Vérifiez votre configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();
