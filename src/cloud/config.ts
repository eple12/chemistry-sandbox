// The Firebase web app this site signs in to and saves into. These values are public by design: what
// anyone may read or write is decided by the Firestore rules (firestore.rules), not by keeping them secret.
// Null: no cloud; the app works as before, from this browser only.
export const firebaseConfig: {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
} | null = {
  apiKey: 'AIzaSyBB4WhcMQB1tpy_rAaN0boXjpTIosA2hCA',
  authDomain: 'chemistry-experiment-4176e.firebaseapp.com',
  projectId: 'chemistry-experiment-4176e',
  storageBucket: 'chemistry-experiment-4176e.firebasestorage.app',
  messagingSenderId: '378916324934',
  appId: '1:378916324934:web:f34b98a05325881e4e6c47',
};

/** The CREATOR: the one account above every rank. firestore.rules names the same id. */
export const CREATOR_UID = 'p2UO2FMhSPSfLdNNCptE6Tofrxt1';
