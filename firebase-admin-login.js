import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  browserLocalPersistence, browserSessionPersistence, getAuth, onAuthStateChanged,
  createUserWithEmailAndPassword, sendPasswordResetEmail, setPersistence,
  signInWithEmailAndPassword, signOut as firebaseSignOut, updateProfile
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
const adminRef = doc(db, "store", "admin");

export function isAdmin(user) {
  return !!user && user.uid === adminUid;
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

export function sendAdminPasswordReset() {
  return sendPasswordResetEmail(auth, adminEmail);
}

export async function signInAdmin(email, password, remember) {
  if (email.toLowerCase() !== adminEmail) {
    throw new Error(`Use o e-mail administrativo cadastrado: ${adminEmail}.`);
  }
  let signedIn = false;
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
    const { user } = await signInWithEmailAndPassword(auth, adminEmail, password);
    signedIn = true;
    if (user.uid !== adminUid) {
      throw new Error("Esta conta não está autorizada para o painel.");
    }
  } catch (error) {
    if (signedIn) await firebaseSignOut(auth).catch(() => {});
    if (!error.code) throw error;
    if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(error.code)) {
      throw new Error("E-mail ou senha incorretos.");
    }
    if (error.code === "auth/too-many-requests") {
      throw new Error("Muitas tentativas de acesso. Aguarde e tente novamente.");
    }
    if (error.code === "auth/network-request-failed") {
      throw new Error("Sem conexão com o Firebase. Verifique a internet e tente novamente.");
    }
    if (error.code === "auth/unauthorized-domain") {
      throw new Error("Este domínio não está autorizado no Firebase Authentication.");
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
  if (!stock.length && Array.isArray(fallback) && fallback.length) {
    await saveInventory(fallback);
    return fallback.slice();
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

export async function ensureCatalog(products, stock) {
  const snapshot = await getDoc(catalogRef);
  if (snapshot.exists()) return false;
  await saveCatalogAndInventory(products, stock);
  return true;
}

export async function loadAdminData(fallback) {
  const snapshot = await getDoc(adminRef);
  const local = fallback || {};
  if (!snapshot.exists()) {
    await saveAdminData(local);
    return local;
  }
  const remote = snapshot.data() || {};
  const hasLocal = ["sales", "debts", "cash", "bills"].some(
    key => Array.isArray(local[key]) && local[key].length
  );
  const hasRemote = ["sales", "debts", "cash", "bills"].some(
    key => Array.isArray(remote[key]) && remote[key].length
  );
  if (hasLocal && !hasRemote) {
    const merged = Object.assign({}, local, remote);
    ["sales", "debts", "cash", "bills"].forEach(key => {
      if (!Array.isArray(merged[key]) || !merged[key].length) {
        if (Array.isArray(local[key])) merged[key] = local[key];
      }
    });
    await saveAdminData(merged);
    return merged;
  }
  return Object.assign({}, local, remote);
}

export function saveAdminData(data) {
  const { stock, ...rest } = data || {};
  return setDoc(adminRef, rest, { merge: true });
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

export async function migrateLegacyOrders(legacyOrders) {
  const user = auth.currentUser;
  if (!isAdmin(user)) throw new Error("Somente a conta administrativa pode importar pedidos.");
  if (!Array.isArray(legacyOrders) || !legacyOrders.length) return 0;
  const batch = writeBatch(db);
  legacyOrders.slice(0, 100).forEach(order => {
    const address = String(order.address || "").slice(0, 300);
    const delivery = order.delivery === "Entrega local" && address ? "Entrega local" : "Retirada na loja";
    const payment = ["Pix", "Dinheiro", "Cartão de crédito na entrega", "Cartão de débito na entrega"].includes(order.payment)
      ? order.payment
      : order.payment === "Cartão" ? "Cartão de crédito na entrega" : "Pix";
    const items = (order.items || []).slice(0, 25).map(item => ({
      name: String(item.name || "Item").slice(0, 120),
      q: Number(item.q || 1),
      price: Number(item.price || 0)
    }));
    if (!items.length) return;
    batch.set(doc(collection(db, "orders")), {
      uid: user.uid,
      createdAt: serverTimestamp(),
      status: "Novo",
      items,
      customer: String(order.customer || "Cliente").slice(0, 120),
      phone: String(order.phone || "-").slice(0, 40),
      delivery,
      address,
      reference: String(order.reference || "").slice(0, 180),
      payment,
      notes: String(order.notes || "").slice(0, 500)
    });
  });
  await batch.commit();
  return legacyOrders.length;
}

export function signOutAdmin() {
  return firebaseSignOut(auth);
}
