import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  browserLocalPersistence, browserSessionPersistence, getAuth, onAuthStateChanged,
  sendEmailVerification, setPersistence, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const app = initializeApp({
  apiKey: "AIzaSyClPurS-ILRwKYLeAs2eCAnFukQazmTJnc",
  authDomain: "countrypub-5599e.firebaseapp.com",
  projectId: "countrypub-5599e",
  appId: "1:919399043245:web:8dd22e429849965cedf624"
});
const auth = getAuth(app);
const adminEmail = "pubcountrypub@gmail.com";

function isAdmin(user) {
  return user?.email === adminEmail && user.emailVerified === true;
}

export function watchAdmin(listener) {
  return onAuthStateChanged(auth, user => listener(isAdmin(user)));
}

export async function signInAdmin(email, password, remember) {
  if (email.toLowerCase() !== adminEmail) {
    throw new Error("Use o e-mail administrativo cadastrado.");
  }
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    const { user } = await signInWithEmailAndPassword(auth, adminEmail, password);
    if (!isAdmin(user)) {
      try {
        await sendEmailVerification(user);
      } finally {
        await signOut(auth);
      }
      throw new Error("Enviamos um link de verificação. Confirme o e-mail e entre novamente.");
    }
  } catch (error) {
    if (!error.code) throw error;
    if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(error.code)) {
      throw new Error("E-mail ou senha incorretos.");
    }
    if (error.code === "auth/too-many-requests") {
      throw new Error("Muitas tentativas. Aguarde um pouco e tente novamente.");
    }
    throw new Error("Não foi possível entrar pelo Firebase. Tente novamente.");
  }
}

export function signOutAdmin() {
  return signOut(auth);
}
