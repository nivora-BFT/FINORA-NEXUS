import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId?: string;
}

export function getFirebaseClientConfig(): FirebaseClientConfig | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY ?? "").trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "").trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "").trim();
  const appId = (import.meta.env.VITE_FIREBASE_APP_ID ?? "").trim();

  if (!apiKey || !authDomain || !projectId) {
    return null;
  }
  return {
    apiKey,
    authDomain,
    projectId,
    ...(appId ? { appId } : {}),
  };
}

export function isFirebaseClientConfigured(): boolean {
  return getFirebaseClientConfig() !== null;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseAuthClient(): Auth | null {
  const config = getFirebaseClientConfig();
  if (!config) return null;

  if (!cachedApp) {
    const existing = getApps();
    cachedApp = existing.length > 0 ? existing[0] : initializeApp(config);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  return cachedAuth;
}

export async function firebaseSignInWithEmail(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) throw new Error("Firebase client configuration is incomplete.");
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function firebaseRegisterWithEmail(
  email: string,
  fullName: string,
  password: string,
): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) throw new Error("Firebase client configuration is incomplete.");
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() });
  }
  return cred.user;
}

export async function firebaseSignInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuthClient();
  if (!auth) throw new Error("Firebase client configuration is incomplete.");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function firebaseSignOutUser(): Promise<void> {
  const auth = getFirebaseAuthClient();
  if (!auth) return;
  await signOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuthClient();
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onIdTokenChanged(auth, callback);
}
