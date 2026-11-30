import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  browserLocalPersistence, browserSessionPersistence, getAuth, onAuthStateChanged,
  createUserWithEmailAndPassword, setPersistence, signInWithEmailAndPassword,
  signOut as firebaseSignOut, updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  addDoc, collection, doc, getDoc, getDocs, getFirestore, serverTimestamp,
  setDoc, updateDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyClPurS-ILRwKYLeAs2eCAnFukQazmTJnc",
  authDomain: "countrypub-5599e.firebaseapp.com",
  projectId: "countrypub-5599e",
  appId: "1:919399043245:web:8dd22e429849965cedf624"
});
const auth = getAuth(app);
const db = getFirestore(app);
const adminEmail = "pubcountrypub@gmail.com";
const adminUid = "mEGLRyqOsOYeIkfLtcLrz4qGseF2";
const catalogRef = doc(db, "store", "catalog");
const inventoryRef = doc(db, "store", "inventory");

function isAdmin(user) {
  return user?.email === adminEmail && user.uid === adminUid && user.emailVerified;
}

export function watchAdmin(listener) {
  return onAuthStateChanged(auth, user => listener(isAdmin(user)));
}

export function watchUser(listener) {
  return onAuthStateChanged(auth, listener);
}

export function getCurrentUser() {
  return auth.currentUser;
}

export async function createAccount(email, password, name) {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  try {
    await updateProfile(user, { displayName: name });
  } catch (error) {
    await firebaseSignOut(auth);
    throw error;
  }
  return user;
}

export function signIn(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function signOut() {
  return firebaseSignOut(auth);
}

export async function signInAdmin(email, password, remember) {
  if (email.toLowerCase() !== adminEmail) {
    throw new Error("Use o e-mail administrativo cadastrado.");
  }
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    const { user } = await signInWithEmailAndPassword(auth, adminEmail, password);
    if (!isAdmin(user)) {
      await firebaseSignOut(auth);
      throw new Error("A conta administrativa precisa ser autorizada e ter o e-mail verificado.");
    }
  } catch (error) {
    if (!error.code) throw error;
    if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(error.code)) {
      throw new Error("E-mail ou senha incorretos.");
    }
    throw new Error("Não foi possível entrar pelo Firebase. Tente novamente.");
  }
}

export async function loadCatalog(fallback) {
  const snapshot = await getDoc(catalogRef);
  if (!snapshot.exists()) return fallback.slice();
  const products = snapshot.data().products;
  if (!Array.isArray(products)) {
    throw new Error("O catálogo do Firestore está em um formato inválido.");
  }
  return products;
}

export async function loadInventory(fallback) {
  const snapshot = await getDoc(inventoryRef);
  if (!snapshot.exists()) {
    if (!isAdmin(auth.currentUser)) {
      throw new Error("Somente a conta administrativa pode inicializar o estoque.");
    }
    await saveInventory(fallback);
    return fallback.slice();
  }
  const stock = snapshot.data().stock;
  if (!Array.isArray(stock)) {
    throw new Error("O estoque do Firestore está em um formato inválido.");
  }
  return stock;
}

export function saveInventory(stock) {
  return setDoc(inventoryRef, { stock }, { merge: true });
}

export function saveCatalogAndInventory(products, stock) {
  const batch = writeBatch(db);
  batch.set(catalogRef, { products }, { merge: true });
  batch.set(inventoryRef, { stock }, { merge: true });
  return batch.commit();
}

export async function placeOrder(order) {
  const user = auth.currentUser;
  if (!user) throw new Error("Entre na sua conta antes de finalizar o pedido.");
  return addDoc(collection(db, "orders"), {
    uid: user.uid,
    createdAt: serverTimestamp(),
    status: "Novo",
    items: order.items,
    customer: order.customer,
    phone: order.phone,
    delivery: order.delivery,
    address: order.address,
    reference: order.reference,
    payment: order.payment,
    notes: order.notes
  });
}

export async function loadOrders() {
  const snapshot = await getDocs(collection(db, "orders"));
  return snapshot.docs.map(document => {
    const order = document.data();
    const createdAt = order.createdAt?.toDate?.() || null;
    return {
      ...order,
      id: document.id,
      date: createdAt ? createdAt.toLocaleString("pt-BR") : "—",
      total: (order.items || []).reduce(
        (total, item) => total + Number(item.price || 0) * Number(item.q || 0),
        0
      )
    };
  }).sort((a, b) => {
    const left = a.createdAt?.toMillis?.() || 0;
    const right = b.createdAt?.toMillis?.() || 0;
    return right - left;
  });
}

export function setOrderStatus(id, status) {
  return updateDoc(doc(db, "orders", id), { status });
}

export function signOutAdmin() {
  return firebaseSignOut(auth);
}
