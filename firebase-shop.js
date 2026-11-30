import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  browserLocalPersistence, createUserWithEmailAndPassword,
  getAuth, onAuthStateChanged, sendEmailVerification, setPersistence,
  signInWithEmailAndPassword, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  addDoc, collection, doc, getDocFromServer, getDocsFromServer, getFirestore,
  limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyClPurS-ILRwKYLeAs2eCAnFukQazmTJnc",
  authDomain: "countrypub-5599e.firebaseapp.com",
  projectId: "countrypub-5599e",
  storageBucket: "countrypub-5599e.firebasestorage.app",
  messagingSenderId: "919399043245",
  appId: "1:919399043245:web:8dd22e429849965cedf624"
});

const adminEmail = "pubcountrypub@gmail.com";
const auth = getAuth(app);
const db = getFirestore(app);
const inventory = doc(db, "store", "inventory");
const catalog = doc(db, "store", "catalog");
const orderCollection = collection(db, "orders");
const catalogStatus = document.getElementById("catalogStatus");

function isAdmin(user) {
  return user?.email === adminEmail && user.emailVerified === true;
}

function requireAdmin() {
  if (!isAdmin(auth.currentUser)) {
    throw new Error("O painel exige a conta administrativa com e-mail verificado.");
  }
}

const shop = {
  get admin() {
    return isAdmin(auth.currentUser);
  },
  get customer() {
    const user = auth.currentUser;
    return user && user.email !== adminEmail ? user : null;
  },
  async signIn(email, password, name) {
    email = email.toLowerCase();
    const admin = email === adminEmail;
    if (admin && name !== null) throw new Error("Entre com a conta já cadastrada no Firebase.");
    if (name !== null && !name) throw new Error("Informe seu nome.");
    try {
      await setPersistence(auth, browserLocalPersistence);
      const { user } = name === null
        ? await signInWithEmailAndPassword(auth, email, password)
        : await createUserWithEmailAndPassword(auth, email, password);
      if (name !== null) await updateProfile(user, { displayName: name });
      if (admin && !user.emailVerified) {
        try { await sendEmailVerification(user); }
        finally { await signOut(auth); }
        throw new Error("Enviamos um link de verificação. Confirme o e-mail e entre novamente.");
      }
    } catch (error) {
      if (!error.code) throw error;
      if (error.code === "auth/email-already-in-use") throw new Error("Este e-mail já tem uma conta.");
      if (error.code === "auth/weak-password") throw new Error("Escolha uma senha mais forte.");
      if (["auth/invalid-credential", "auth/user-not-found", "auth/wrong-password"].includes(error.code)) {
        throw new Error("E-mail ou senha incorretos.");
      }
      if (error.code === "auth/too-many-requests") throw new Error("Muitas tentativas. Tente novamente mais tarde.");
      throw new Error("Não foi possível acessar a conta. Confira a conexão e a configuração do Firebase.");
    } finally {
      window.dispatchEvent(new Event("shop-auth"));
    }
  },
  logout() {
    return signOut(auth);
  },
  async loadAdmin() {
    requireAdmin();
    const snapshot = await getDocFromServer(inventory);
    return snapshot.data();
  },
  saveAdmin(data, revision) {
    requireAdmin();
    return runTransaction(db, async transaction => {
      const snapshot = await transaction.get(inventory);
      if ((snapshot.data()?.revision || 0) !== revision) {
        throw new Error("O estoque foi atualizado em outra sessão. Confira os dados e tente novamente.");
      }
      writeInventory(transaction, data, revision + 1);
      return revision + 1;
    });
  },
  async sendOrder(form, cart) {
    const user = this.customer;
    if (!user) throw new Error("Entre na sua conta para enviar o pedido.");
    if (!cart.length || cart.length > 25) throw new Error("O pedido deve ter de 1 a 25 produtos diferentes.");
    const request = {
      uid: user.uid,
      createdAt: serverTimestamp(),
      status: "Novo",
      items: cart.map(({ id, q }) => ({ id, q })),
      customer: String(form.get("name") || "").trim(),
      phone: String(form.get("phone") || "").trim(),
      delivery: form.get("delivery"),
      address: String(form.get("address") || "").trim(),
      reference: String(form.get("reference") || "").trim(),
      payment: form.get("payment"),
      notes: String(form.get("notes") || "").trim()
    };
    if (!request.customer || !request.phone || (request.delivery === "Entrega local" && !request.address)) {
      throw new Error("Preencha os dados de contato e entrega.");
    }
    try { await addDoc(orderCollection, request); }
    catch (error) { throw new Error("Não foi possível enviar o pedido. Confira a conexão e tente novamente."); }
  },
  async loadOrders() {
    requireAdmin();
    const snapshot = await getDocsFromServer(query(orderCollection, orderBy("createdAt", "desc"), limit(100)));
    const products = (await getDocFromServer(catalog)).data()?.products || [];
    return snapshot.docs.map(entry => {
      const order = entry.data();
      return {
        ...order,
        id: entry.id,
        date: order.createdAt?.toDate().toLocaleString("pt-BR") || "",
        items: order.confirmedItems || order.items.filter(isOrderItem).map(item => ({
          q: item.q,
          name: products.find(product => product.id === item.id)?.name || "Produto indisponível"
        }))
      };
    });
  },
  confirmOrder(id) {
    requireAdmin();
    return runTransaction(db, async transaction => {
      const orderRef = doc(orderCollection, id);
      const order = (await transaction.get(orderRef)).data();
      const current = (await transaction.get(inventory)).data();
      if (!order || order.status !== "Novo") throw new Error("Este pedido já foi processado.");
      if (!current || !order.items.every(isOrderItem)) throw new Error("Os itens deste pedido são inválidos.");
      const { data, revision } = current;
      const confirmedItems = order.items.map(({ id, q }) => {
        const item = data.stock.find(entry => entry.product?.id === id);
        if (!item || q > item.q) throw new Error("Estoque insuficiente para confirmar o pedido.");
        item.q -= q;
        return { name: item.n, q, price: item.p };
      });
      const total = confirmedItems.reduce((sum, item) => sum + Math.round(item.price * 100) * item.q, 0) / 100;
      transaction.update(orderRef, { status: "Confirmado", confirmedItems, total, confirmedAt: serverTimestamp() });
      writeInventory(transaction, data, revision + 1);
    });
  }
};

function isOrderItem(item) {
  return item && typeof item.id === "string" && Number.isSafeInteger(item.q) && item.q > 0;
}

function writeInventory(transaction, data, revision) {
  const products = data.stock.filter(item => item.product).map(item => ({
    ...item.product, name: item.n, price: item.p, quantity: item.q
  }));
  transaction.set(inventory, { data, revision });
  transaction.set(catalog, { products });
}

window.shop = shop;
onAuthStateChanged(auth, () => window.dispatchEvent(new Event("shop-auth")));
onSnapshot(catalog, { includeMetadataChanges: true }, snapshot => {
  if (snapshot.metadata.fromCache && !snapshot.exists()) return;
  siteProducts = snapshot.data()?.products || [];
  renderStoreProducts();
  syncCart();
  catalogStatus.textContent = siteProducts.length ? "" : "Ainda não há produtos cadastrados.";
}, () => {
  catalogStatus.textContent = "Não foi possível carregar o catálogo. Confira a conexão e tente novamente.";
});
