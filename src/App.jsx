import { useState, useEffect } from "react";

// ─── Helpers ───────────────────────────────────────────────────────────────
function genTxnId() {
  return "TXN" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2,5).toUpperCase();
}
function genAccNo() {
  return "PK" + Math.floor(10000000 + Math.random() * 90000000);
}
function formatPKR(n) {
  return "₨ " + Number(n).toLocaleString("en-PK");
}
function getNow() {
  return new Date().toLocaleString("en-PK");
}
function getChain(txnId, txns) {
  const chain = [];
  let current = txns.find(t => t.id === txnId);
  while (current && current.parentId) {
    const parent = txns.find(t => t.id === current.parentId);
    if (parent) chain.unshift(parent);
    current = parent;
  }
  return chain;
}
function getDescendants(txnId, txns) {
  const result = [];
  const queue = [txnId];
  while (queue.length) {
    const id = queue.shift();
    const children = txns.filter(t => t.parentId === id);
    children.forEach(c => { result.push(c); queue.push(c.id); });
  }
  return result;
}

const ADMIN_PASS = "admin123";
const ACC_TYPES = ["Savings", "Current", "Business", "Fixed Deposit"];

// ─── Main App ───────────────────────────────────────────────────────────────
export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [pass, setPass] = useState("");
  const [passErr, setPassErr] = useState(false);

  const [txns, setTxns] = useState(() => {
    try { return JSON.parse(localStorage.getItem("txnData") || "[]"); } catch { return []; }
  });
  const [accounts, setAccounts] = useState(() => {
    try { return JSON.parse(localStorage.getItem("accData") || "[]"); } catch { return []; }
  });

  const [view, setView] = useState("dashboard");
  const [selectedTxn, setSelectedTxn] = useState(null);
  const [selectedAcc, setSelectedAcc] = useState(null);
  const [splitModal, setSplitModal] = useState(null);
  const [accModal, setAccModal] = useState(false);
  const [editAccModal, setEditAccModal] = useState(null);

  const [newTxn, setNewTxn] = useState({ fromAccId: "", toAccId: "", amount: "", note: "" });
  const [splits, setSplits] = useState([{ toAccId: "", amount: "", note: "" }]);
  const [searchId, setSearchId] = useState("");
  const [traceResult, setTraceResult] = useState(null);
  const [notif, setNotif] = useState(null);

  const [newAcc, setNewAcc] = useState({
    holderName: "", accNumber: "", cnic: "", phone: "", type: "Savings",
    address: "", openingBalance: "",
  });

  useEffect(() => { localStorage.setItem("txnData", JSON.stringify(txns)); }, [txns]);
  useEffect(() => { localStorage.setItem("accData", JSON.stringify(accounts)); }, [accounts]);

  function showNotif(msg, type = "success") {
    setNotif({ msg, type });
    setTimeout(() => setNotif(null), 2800);
  }

  function login() {
    if (pass === ADMIN_PASS) { setLoggedIn(true); setPassErr(false); }
    else { setPassErr(true); }
  }

  function getAccBalance(accId) {
    const acc = accounts.find(a => a.id === accId);
    const opening = acc ? Number(acc.openingBalance || 0) : 0;
    const received = txns.filter(t => t.toAccId === accId).reduce((s, t) => s + t.amount, 0);
    const sent = txns.filter(t => t.fromAccId === accId).reduce((s, t) => s + t.amount, 0);
    return opening + received - sent;
  }

  function getAccTxns(accId) {
    return txns.filter(t => t.fromAccId === accId || t.toAccId === accId);
  }

  function createAccount() {
    if (!newAcc.holderName.trim() || !newAcc.cnic.trim() || !newAcc.phone.trim()) {
      showNotif("Holder Name, CNIC aur Phone required hai!", "error"); return;
    }
    const acc = {
      id: "ACC" + Date.now().toString(36).toUpperCase(),
      accNumber: newAcc.accNumber.trim() || genAccNo(),
      holderName: newAcc.holderName.trim(),
      cnic: newAcc.cnic.trim(),
      phone: newAcc.phone.trim(),
      type: newAcc.type,
      address: newAcc.address.trim(),
      openingBalance: Number(newAcc.openingBalance || 0),
      createdAt: getNow(),
      status: "active",
    };
    setAccounts(a => [acc, ...a]);
    setNewAcc({ holderName: "", accNumber: "", cnic: "", phone: "", type: "Savings", address: "", openingBalance: "" });
    setAccModal(false);
    showNotif("Account created! No: " + acc.accNumber);
  }

  function deleteAccount(id) {
    setAccounts(a => a.filter(ac => ac.id !== id));
    showNotif("Account deleted", "error");
  }

  function saveEditAcc() {
    setAccounts(a => a.map(ac => ac.id === editAccModal.id ? { ...editAccModal } : ac));
    setEditAccModal(null);
    showNotif("Account updated!");
  }

  function createTransaction() {
    if (!newTxn.fromAccId || !newTxn.toAccId) {
      showNotif("From aur To account select karo!", "error"); return;
    }
    if (newTxn.fromAccId === newTxn.toAccId) {
      showNotif("Same account se same account nahi!", "error"); return;
    }
    if (!newTxn.amount || isNaN(newTxn.amount) || Number(newTxn.amount) <= 0) {
      showNotif("Valid amount daalo!", "error"); return;
    }
    const fromAcc = accounts.find(a => a.id === newTxn.fromAccId);
    const toAcc = accounts.find(a => a.id === newTxn.toAccId);
    const tx = {
      id: genTxnId(), parentId: null, ancestorChain: [],
      fromAccId: newTxn.fromAccId, toAccId: newTxn.toAccId,
      sender: fromAcc ? fromAcc.holderName : "",
      receiver: toAcc ? toAcc.holderName : "",
      senderAccNo: fromAcc ? fromAcc.accNumber : "",
      receiverAccNo: toAcc ? toAcc.accNumber : "",
      amount: Number(newTxn.amount), note: newTxn.note.trim(),
      status: "completed", createdAt: getNow(),
    };
    setTxns(t => [tx, ...t]);
    setNewTxn({ fromAccId: "", toAccId: "", amount: "", note: "" });
    showNotif("TXN created! ID: " + tx.id);
    setView("transactions");
  }

  function addSplitRow() { setSplits(s => [...s, { toAccId: "", amount: "", note: "" }]); }
  function removeSplitRow(i) { setSplits(s => s.filter((_, idx) => idx !== i)); }
  function updateSplit(i, field, val) { setSplits(s => s.map((r, idx) => idx === i ? { ...r, [field]: val } : r)); }

  function executeSplit() {
    const parent = splitModal;
    const totalSplit = splits.reduce((s, r) => s + Number(r.amount || 0), 0);
    if (totalSplit > parent.amount) {
      showNotif("Split total exceeds " + formatPKR(parent.amount) + "!", "error"); return;
    }
    for (let r of splits) {
      if (!r.toAccId || !r.amount || isNaN(r.amount) || Number(r.amount) <= 0) {
        showNotif("Har split mein account aur amount chahiye!", "error"); return;
      }
    }
    const parentChain = parent.ancestorChain ? [...parent.ancestorChain, parent.id] : [parent.id];
    const newTxns = splits.map(r => {
      const toAcc = accounts.find(a => a.id === r.toAccId);
      const fromAcc = accounts.find(a => a.id === parent.toAccId);
      return {
        id: genTxnId(), parentId: parent.id, ancestorChain: parentChain,
        fromAccId: parent.toAccId, toAccId: r.toAccId,
        sender: fromAcc ? fromAcc.holderName : parent.receiver,
        receiver: toAcc ? toAcc.holderName : "",
        senderAccNo: fromAcc ? fromAcc.accNumber : "",
        receiverAccNo: toAcc ? toAcc.accNumber : "",
        amount: Number(r.amount), note: r.note.trim(),
        status: "completed", createdAt: getNow(),
      };
    });
    setTxns(t => [...newTxns, ...t]);
    setSplitModal(null);
    setSplits([{ toAccId: "", amount: "", note: "" }]);
    showNotif(splits.length + " split transactions created!");
  }

  function traceTransaction() {
    const found = txns.find(t => t.id === searchId.trim().toUpperCase());
    if (!found) { showNotif("Transaction ID nahi mila!", "error"); setTraceResult(null); return; }
    setTraceResult({ txn: found, chain: getChain(found.id, txns), descendants: getDescendants(found.id, txns) });
  }

  const rootTxns = txns.filter(t => !t.parentId);

  if (!loggedIn) {
    return (
      <div style={{
        minHeight: "100vh", background: "#060A14",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'DM Sans', sans-serif",
      }}>
        <Styles />
        <div style={{
          background: "#0D1526", border: "1px solid #1A2840",
          borderRadius: 24, padding: "40px 36px", width: "100%", maxWidth: 380,
          boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
        }}>
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 18,
              background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 28, margin: "0 auto 16px",
            }}>🏛</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: "#E8F0FF" }}>TxnTrace</div>
            <div style={{ fontSize: 13, color: "#4A6080", marginTop: 4 }}>Bank Transaction Tracking System</div>
          </div>
          <FLabel>Admin Password</FLabel>
          <input type="password" placeholder="Enter password" value={pass}
            onChange={e => setPass(e.target.value)} onKeyDown={e => e.key === "Enter" && login()}
            style={{
              width: "100%", background: "#0A1220", border: "1px solid " + (passErr ? "#FF4B6E" : "#1A2840"),
              borderRadius: 12, padding: "13px 16px", color: "#E8F0FF", fontSize: 15, outline: "none", boxSizing: "border-box",
            }} />
          {passErr && <div style={{ color: "#FF4B6E", fontSize: 12, marginTop: 6 }}>Wrong password</div>}
          <button onClick={login} style={{
            width: "100%", padding: 14, borderRadius: 12, marginTop: 14,
            background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
            border: "none", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
          }}>Login as Admin</button>
          <div style={{ textAlign: "center", fontSize: 11, color: "#2A3A50", marginTop: 12 }}>Default: admin123</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#060A14", color: "#C8D8F0", fontFamily: "'DM Sans', sans-serif", paddingBottom: 80 }}>
      <Styles />

      {notif && (
        <div style={{
          position: "fixed", top: 20, right: 20, zIndex: 9999,
          background: notif.type === "error" ? "#FF4B6E" : "#00C896",
          color: "#fff", padding: "12px 22px", borderRadius: 12,
          fontWeight: 600, fontSize: 13, boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
          animation: "slideIn 0.3s ease",
        }}>{notif.msg}</div>
      )}

      <div style={{
        background: "#0D1526", borderBottom: "1px solid #1A2840",
        padding: "14px 20px", display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
            display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18,
          }}>🏛</div>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: "#E8F0FF" }}>TxnTrace</div>
            <div style={{ fontSize: 10, color: "#2A4060", letterSpacing: 1.5 }}>ADMIN PANEL</div>
          </div>
        </div>
        <button onClick={() => setLoggedIn(false)} style={{
          background: "none", border: "1px solid #1A2840", borderRadius: 8,
          color: "#4A6080", padding: "6px 14px", cursor: "pointer", fontSize: 12,
        }}>Logout</button>
      </div>

      <div style={{
        background: "#0A1220", borderBottom: "1px solid #1A2840",
        display: "flex", gap: 4, padding: "8px 12px", overflowX: "auto",
        position: "sticky", top: 0, zIndex: 100,
      }}>
        {[
          { key: "dashboard", icon: "📊", label: "Dashboard" },
          { key: "accounts", icon: "👥", label: "Accounts" },
          { key: "new", icon: "✚", label: "New TXN" },
          { key: "transactions", icon: "📋", label: "All TXNs" },
          { key: "trace", icon: "🔍", label: "Trace" },
        ].map(tab => (
          <button key={tab.key} onClick={() => { setView(tab.key); setSelectedTxn(null); setSelectedAcc(null); setTraceResult(null); }} style={{
            background: view === tab.key ? "#1A6EF7" : "transparent",
            border: "none", borderRadius: 9,
            color: view === tab.key ? "#fff" : "#4A6080",
            padding: "8px 14px", cursor: "pointer", fontWeight: 600, fontSize: 12,
            display: "flex", alignItems: "center", gap: 5, whiteSpace: "nowrap",
          }}>
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "20px 16px", animation: "fadeIn 0.3s ease" }}>

        {/* DASHBOARD */}
        {view === "dashboard" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
              {[
                { label: "Accounts", val: accounts.length, icon: "👥", color: "#1A6EF7" },
                { label: "Total TXNs", val: txns.length, icon: "📄", color: "#00C896" },
                { label: "Splits", val: txns.filter(t => t.parentId).length, icon: "🔀", color: "#F59E0B" },
              ].map(s => (
                <div key={s.label} style={{ background: "#0D1526", borderRadius: 14, padding: "16px 14px", border: "1px solid " + s.color + "22" }}>
                  <div style={{ fontSize: 22 }}>{s.icon}</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: s.color }}>{s.val}</div>
                  <div style={{ fontSize: 11, color: "#2A4060", marginTop: 2 }}>{s.label}</div>
                </div>
              ))}
            </div>

            <div style={{
              background: "linear-gradient(135deg, #0D1E3E, #0A1628)",
              borderRadius: 18, padding: 24, marginBottom: 20, border: "1px solid #1A3060",
            }}>
              <div style={{ fontSize: 11, color: "#2A5090", letterSpacing: 2, textTransform: "uppercase", marginBottom: 8 }}>Total Volume</div>
              <div style={{ fontSize: 34, fontWeight: 800, color: "#1A6EF7" }}>
                {formatPKR(rootTxns.reduce((s, t) => s + t.amount, 0))}
              </div>
            </div>

            {accounts.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: "#4A6080", fontWeight: 700, letterSpacing: 1, marginBottom: 12 }}>ACCOUNT BALANCES</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 20 }}>
                  {accounts.slice(0, 4).map(acc => (
                    <div key={acc.id} onClick={() => { setSelectedAcc(acc); setView("accounts"); }} className="txnrow" style={{
                      background: "#0D1526", borderRadius: 12, padding: "14px 16px",
                      border: "1px solid #1A2840", cursor: "pointer",
                    }}>
                      <div style={{ fontSize: 11, color: "#2A5090", marginBottom: 4 }}>{acc.accNumber}</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#E8F0FF", marginBottom: 2 }}>{acc.holderName}</div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "#00C896" }}>{formatPKR(getAccBalance(acc.id))}</div>
                      <div style={{ fontSize: 10, color: "#2A4060", marginTop: 4 }}>{acc.type}</div>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div style={{ fontSize: 12, color: "#4A6080", fontWeight: 700, letterSpacing: 1, marginBottom: 12 }}>RECENT TRANSACTIONS</div>
            {txns.slice(0, 5).map(tx => (
              <TxnRow key={tx.id} tx={tx} txns={txns} onClick={() => { setSelectedTxn(tx); setView("transactions"); }} />
            ))}
            {txns.length === 0 && (
              <div style={{ textAlign: "center", color: "#2A3A55", padding: 40, fontSize: 14 }}>
                Pehle accounts banao, phir transactions karo!
              </div>
            )}
          </div>
        )}

        {/* ACCOUNTS LIST */}
        {view === "accounts" && !selectedAcc && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div style={{ fontSize: 20, fontWeight: 800, color: "#E8F0FF" }}>Accounts</div>
              <button onClick={() => setAccModal(true)} style={{
                background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
                border: "none", borderRadius: 10, color: "#fff",
                padding: "9px 18px", cursor: "pointer", fontWeight: 700, fontSize: 13,
              }}>+ New Account</button>
            </div>

            {accounts.length === 0 ? (
              <div style={{
                textAlign: "center", color: "#2A3A55", padding: 60, fontSize: 14,
                background: "#0D1526", borderRadius: 18, border: "1px dashed #1A2840",
              }}>
                Koi account nahi hai.{" "}
                <span style={{ color: "#1A6EF7", cursor: "pointer" }} onClick={() => setAccModal(true)}>
                  + Pehla account banao
                </span>
              </div>
            ) : accounts.map(acc => (
              <div key={acc.id} className="txnrow" onClick={() => setSelectedAcc(acc)} style={{
                background: "#0D1526", borderRadius: 14, padding: "18px 20px",
                marginBottom: 12, border: "1px solid #1A2840", cursor: "pointer",
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 12 }}>
                  <div style={{
                    width: 46, height: 46, borderRadius: 12,
                    background: "linear-gradient(135deg, #1A6EF722, #0A4ACF22)",
                    border: "1px solid #1A6EF733",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22,
                    flexShrink: 0,
                  }}>
                    {acc.type === "Savings" ? "💰" : acc.type === "Current" ? "💼" : acc.type === "Business" ? "🏢" : "🔒"}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "#E8F0FF" }}>{acc.holderName}</div>
                    <div style={{ fontSize: 12, color: "#2A5090" }}>{acc.accNumber} · {acc.type}</div>
                    <div style={{ fontSize: 11, color: "#1A3060" }}>CNIC: {acc.cnic} · {acc.phone}</div>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  <InfoChip label="Balance" val={formatPKR(getAccBalance(acc.id))} color="#00C896" />
                  <InfoChip label="TXNs" val={getAccTxns(acc.id).length} color="#1A6EF7" />
                  <InfoChip label="Status" val={acc.status === "active" ? "Active" : "Blocked"} color={acc.status === "active" ? "#00C896" : "#FF4B6E"} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ACCOUNT DETAIL */}
        {view === "accounts" && selectedAcc && (
          <div>
            <button onClick={() => setSelectedAcc(null)} style={{
              background: "none", border: "1px solid #1A2840", borderRadius: 8,
              color: "#4A6080", padding: "7px 14px", cursor: "pointer", fontSize: 13, marginBottom: 20,
            }}>← Back</button>

            <div style={{
              background: "linear-gradient(135deg, #0D1E3E, #0A1628)",
              borderRadius: 20, padding: 24, marginBottom: 16, border: "1px solid #1A3060",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{
                    width: 52, height: 52, borderRadius: 14,
                    background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
                    display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26,
                  }}>
                    {selectedAcc.type === "Savings" ? "💰" : selectedAcc.type === "Current" ? "💼" : selectedAcc.type === "Business" ? "🏢" : "🔒"}
                  </div>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: "#E8F0FF" }}>{selectedAcc.holderName}</div>
                    <div style={{ fontSize: 13, color: "#2A5090" }}>{selectedAcc.type} Account</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={() => setEditAccModal({ ...selectedAcc })} style={{
                    background: "#1A2840", border: "none", borderRadius: 8,
                    color: "#C8D8F0", padding: "7px 12px", cursor: "pointer", fontSize: 12,
                  }}>Edit</button>
                  <button onClick={() => { deleteAccount(selectedAcc.id); setSelectedAcc(null); }} style={{
                    background: "#FF4B6E22", border: "1px solid #FF4B6E44", borderRadius: 8,
                    color: "#FF4B6E", padding: "7px 12px", cursor: "pointer", fontSize: 12,
                  }}>Delete</button>
                </div>
              </div>

              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, color: "#2A5090", letterSpacing: 2, marginBottom: 6 }}>CURRENT BALANCE</div>
                <div style={{ fontSize: 36, fontWeight: 800, color: "#00C896" }}>{formatPKR(getAccBalance(selectedAcc.id))}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {[
                  { label: "Account No.", val: selectedAcc.accNumber },
                  { label: "CNIC", val: selectedAcc.cnic },
                  { label: "Phone", val: selectedAcc.phone },
                  { label: "Opening Balance", val: formatPKR(selectedAcc.openingBalance || 0) },
                  { label: "Account Type", val: selectedAcc.type },
                  { label: "Opened On", val: selectedAcc.createdAt },
                ].map(f => (
                  <div key={f.label} style={{ background: "#060E1C", borderRadius: 10, padding: "10px 14px" }}>
                    <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 3 }}>{f.label.toUpperCase()}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#C8D8F0" }}>{f.val}</div>
                  </div>
                ))}
              </div>
              {selectedAcc.address ? (
                <div style={{ background: "#060E1C", borderRadius: 10, padding: "10px 14px", marginTop: 10 }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 3 }}>ADDRESS</div>
                  <div style={{ fontSize: 13, color: "#C8D8F0" }}>{selectedAcc.address}</div>
                </div>
              ) : null}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 20 }}>
              {[
                { label: "Received", val: formatPKR(txns.filter(t => t.toAccId === selectedAcc.id).reduce((s, t) => s + t.amount, 0)), color: "#00C896" },
                { label: "Sent", val: formatPKR(txns.filter(t => t.fromAccId === selectedAcc.id).reduce((s, t) => s + t.amount, 0)), color: "#FF4B6E" },
                { label: "Total TXNs", val: getAccTxns(selectedAcc.id).length, color: "#1A6EF7" },
              ].map(s => (
                <div key={s.label} style={{ background: "#0D1526", borderRadius: 12, padding: 14, border: "1px solid " + s.color + "22" }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 4 }}>{s.label}</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: s.color }}>{s.val}</div>
                </div>
              ))}
            </div>

            <div style={{ fontSize: 12, color: "#4A6080", fontWeight: 700, letterSpacing: 1, marginBottom: 12 }}>TRANSACTIONS</div>
            {getAccTxns(selectedAcc.id).length === 0 ? (
              <div style={{ textAlign: "center", color: "#2A3A55", padding: 40, fontSize: 13 }}>
                Is account ki koi transaction nahi.
              </div>
            ) : getAccTxns(selectedAcc.id).map(tx => {
              const isIn = tx.toAccId === selectedAcc.id;
              return (
                <div key={tx.id} onClick={() => { setSelectedTxn(tx); setView("transactions"); }} className="txnrow" style={{
                  background: "#0D1526", borderRadius: 12, padding: "14px 16px",
                  marginBottom: 10, border: "1px solid #1A2840", cursor: "pointer",
                  display: "flex", justifyContent: "space-between", alignItems: "center",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      width: 38, height: 38, borderRadius: 10,
                      background: isIn ? "#00C89622" : "#FF4B6E22",
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
                    }}>
                      {isIn ? "⬇" : "⬆"}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#C8D8F0" }}>{tx.id}</div>
                      <div style={{ fontSize: 11, color: "#2A4060" }}>
                        {isIn ? ("From: " + tx.sender + " (" + tx.senderAccNo + ")") : ("To: " + tx.receiver + " (" + tx.receiverAccNo + ")")}
                      </div>
                      <div style={{ fontSize: 10, color: "#1A3060" }}>{tx.createdAt}</div>
                    </div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 14, color: isIn ? "#00C896" : "#FF4B6E" }}>
                    {isIn ? "+" : "-"}{formatPKR(tx.amount)}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* NEW TRANSACTION */}
        {view === "new" && (
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "#E8F0FF", marginBottom: 20 }}>New Transaction</div>
            {accounts.length < 2 ? (
              <div style={{ background: "#0D1526", borderRadius: 18, padding: 30, textAlign: "center", border: "1px dashed #1A2840" }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>👥</div>
                <div style={{ color: "#4A6080", fontSize: 14, marginBottom: 16 }}>Kam se kam 2 accounts chahiye!</div>
                <button onClick={() => { setView("accounts"); setAccModal(true); }} style={{
                  background: "#1A6EF7", border: "none", borderRadius: 10,
                  color: "#fff", padding: "10px 20px", cursor: "pointer", fontWeight: 700,
                }}>+ Account Banao</button>
              </div>
            ) : (
              <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #1A2840" }}>
                <FLabel>From Account</FLabel>
                <AccSelect value={newTxn.fromAccId} onChange={e => setNewTxn(f => ({ ...f, fromAccId: e.target.value }))}
                  accounts={accounts} getBalance={getAccBalance} exclude={newTxn.toAccId} placeholder="-- Sender Account --" />
                <FLabel>To Account</FLabel>
                <AccSelect value={newTxn.toAccId} onChange={e => setNewTxn(f => ({ ...f, toAccId: e.target.value }))}
                  accounts={accounts} getBalance={getAccBalance} exclude={newTxn.fromAccId} placeholder="-- Receiver Account --" />
                <FLabel>Amount (Rs.)</FLabel>
                <FInput type="number" placeholder="e.g. 50000" value={newTxn.amount}
                  onChange={e => setNewTxn(f => ({ ...f, amount: e.target.value }))} />
                <FLabel>Note (Optional)</FLabel>
                <FInput placeholder="e.g. Rent payment" value={newTxn.note}
                  onChange={e => setNewTxn(f => ({ ...f, note: e.target.value }))} />
                <button onClick={createTransaction} style={{
                  width: "100%", padding: 14, borderRadius: 12, marginTop: 16,
                  background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
                  border: "none", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
                }}>Create Transaction</button>
              </div>
            )}
          </div>
        )}

        {/* ALL TRANSACTIONS */}
        {view === "transactions" && !selectedTxn && (
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "#E8F0FF", marginBottom: 20 }}>All Transactions</div>
            {txns.length === 0 ? (
              <div style={{ textAlign: "center", color: "#2A3A55", padding: 60, fontSize: 14 }}>Koi transaction nahi hai.</div>
            ) : txns.map(tx => (
              <TxnRow key={tx.id} tx={tx} txns={txns} onClick={() => setSelectedTxn(tx)} />
            ))}
          </div>
        )}

        {/* TRANSACTION DETAIL */}
        {view === "transactions" && selectedTxn && (
          <div>
            <button onClick={() => setSelectedTxn(null)} style={{
              background: "none", border: "1px solid #1A2840", borderRadius: 8,
              color: "#4A6080", padding: "7px 14px", cursor: "pointer", fontSize: 13, marginBottom: 20,
            }}>Back</button>

            <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #1A2840", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                <div>
                  <div style={{ fontSize: 11, color: "#2A5090", letterSpacing: 2, marginBottom: 6 }}>TRANSACTION ID</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#1A6EF7" }}>{selectedTxn.id}</div>
                </div>
                <div style={{
                  background: selectedTxn.parentId ? "#F59E0B22" : "#1A6EF722",
                  border: "1px solid " + (selectedTxn.parentId ? "#F59E0B44" : "#1A6EF744"),
                  borderRadius: 8, padding: "4px 12px", fontSize: 11,
                  color: selectedTxn.parentId ? "#F59E0B" : "#1A6EF7", fontWeight: 700,
                }}>
                  {selectedTxn.parentId ? "SPLIT" : "ROOT"}
                </div>
              </div>

              <div style={{ background: "#060E1C", borderRadius: 14, padding: 16, marginBottom: 16, display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 4 }}>FROM</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#E8F0FF" }}>{selectedTxn.sender}</div>
                  <div style={{ fontSize: 11, color: "#2A5090" }}>{selectedTxn.senderAccNo}</div>
                </div>
                <div style={{ fontSize: 20, color: "#1A6EF7" }}>→</div>
                <div style={{ flex: 1, textAlign: "right" }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 4 }}>TO</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: "#E8F0FF" }}>{selectedTxn.receiver}</div>
                  <div style={{ fontSize: 11, color: "#2A5090" }}>{selectedTxn.receiverAccNo}</div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
                <div style={{ background: "#060E1C", borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 3 }}>AMOUNT</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "#00C896" }}>{formatPKR(selectedTxn.amount)}</div>
                </div>
                <div style={{ background: "#060E1C", borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 3 }}>DATE</div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "#C8D8F0" }}>{selectedTxn.createdAt}</div>
                </div>
              </div>

              {selectedTxn.note ? (
                <div style={{ background: "#060E1C", borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
                  <div style={{ fontSize: 10, color: "#2A4060", marginBottom: 3 }}>NOTE</div>
                  <div style={{ fontSize: 13, color: "#C8D8F0" }}>{selectedTxn.note}</div>
                </div>
              ) : null}

              {selectedTxn.ancestorChain && selectedTxn.ancestorChain.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, color: "#F59E0B", letterSpacing: 1.5, marginBottom: 10, fontWeight: 700 }}>
                    MONEY TRAIL (ADMIN ONLY)
                  </div>
                  {selectedTxn.ancestorChain.map((ancId, i) => {
                    const anc = txns.find(t => t.id === ancId);
                    return (
                      <div key={ancId} style={{
                        background: "#0A1220", borderRadius: 8, padding: "10px 14px",
                        marginBottom: 6, border: "1px solid #F59E0B22",
                        display: "flex", justifyContent: "space-between",
                      }}>
                        <div>
                          <span style={{ color: "#F59E0B", fontWeight: 700, fontSize: 12 }}>Level {i + 1} — {ancId}</span>
                          {anc ? <div style={{ fontSize: 11, color: "#4A6080" }}>{anc.sender} ({anc.senderAccNo}) → {anc.receiver} ({anc.receiverAccNo})</div> : null}
                        </div>
                        {anc ? <span style={{ color: "#F59E0B", fontWeight: 700, fontSize: 12 }}>{formatPKR(anc.amount)}</span> : null}
                      </div>
                    );
                  })}
                  <div style={{
                    background: "#0A1628", borderRadius: 8, padding: "10px 14px",
                    border: "2px solid #1A6EF7", display: "flex", justifyContent: "space-between",
                  }}>
                    <span style={{ color: "#1A6EF7", fontWeight: 700, fontSize: 12 }}>THIS — {selectedTxn.id}</span>
                    <span style={{ color: "#00C896", fontWeight: 700 }}>{formatPKR(selectedTxn.amount)}</span>
                  </div>
                </div>
              )}

              {(() => {
                const ds = txns.filter(t => t.parentId === selectedTxn.id);
                if (!ds.length) return null;
                return (
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 11, color: "#00C896", letterSpacing: 1.5, marginBottom: 10, fontWeight: 700 }}>
                      DIRECT SPLITS ({ds.length})
                    </div>
                    {ds.map(s => (
                      <div key={s.id} onClick={() => setSelectedTxn(s)} style={{
                        background: "#060E1C", borderRadius: 10, padding: "10px 14px",
                        marginBottom: 6, cursor: "pointer", border: "1px solid #00C89622",
                        display: "flex", justifyContent: "space-between",
                      }}>
                        <div>
                          <span style={{ color: "#00C896", fontWeight: 700, fontSize: 12 }}>{s.id}</span>
                          <div style={{ fontSize: 11, color: "#4A6080" }}>{s.receiver} ({s.receiverAccNo})</div>
                        </div>
                        <span style={{ color: "#00C896", fontWeight: 700 }}>{formatPKR(s.amount)}</span>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {accounts.length >= 2 && (
                <button onClick={() => { setSplitModal(selectedTxn); setSplits([{ toAccId: "", amount: "", note: "" }]); }} style={{
                  width: "100%", padding: 12, borderRadius: 12,
                  background: "transparent", border: "2px solid #1A6EF7",
                  color: "#1A6EF7", fontWeight: 700, fontSize: 14, cursor: "pointer",
                }}>
                  Split This Transaction
                </button>
              )}
            </div>
          </div>
        )}

        {/* TRACE */}
        {view === "trace" && (
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "#E8F0FF", marginBottom: 20 }}>Trace Transaction</div>
            <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #1A2840", marginBottom: 20 }}>
              <FLabel>Transaction ID daalo</FLabel>
              <div style={{ display: "flex", gap: 10 }}>
                <FInput placeholder="e.g. TXN1A2B3C" value={searchId}
                  onChange={e => setSearchId(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && traceTransaction()}
                  style={{ flex: 1 }} />
                <button onClick={traceTransaction} style={{
                  padding: "11px 20px", borderRadius: 12, background: "#1A6EF7",
                  border: "none", color: "#fff", fontWeight: 700, cursor: "pointer",
                }}>Trace</button>
              </div>
            </div>

            {traceResult && (
              <div>
                <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #1A6EF733", marginBottom: 16 }}>
                  <div style={{ fontSize: 11, color: "#2A5090", letterSpacing: 2, marginBottom: 8 }}>FOUND</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: "#1A6EF7", marginBottom: 16 }}>{traceResult.txn.id}</div>
                  <div style={{ background: "#060E1C", borderRadius: 12, padding: 14, marginBottom: 12, display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 10, color: "#2A4060" }}>FROM</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#E8F0FF" }}>{traceResult.txn.sender}</div>
                      <div style={{ fontSize: 11, color: "#2A5090" }}>{traceResult.txn.senderAccNo}</div>
                    </div>
                    <div style={{ color: "#1A6EF7" }}>→</div>
                    <div style={{ flex: 1, textAlign: "right" }}>
                      <div style={{ fontSize: 10, color: "#2A4060" }}>TO</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#E8F0FF" }}>{traceResult.txn.receiver}</div>
                      <div style={{ fontSize: 11, color: "#2A5090" }}>{traceResult.txn.receiverAccNo}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "#00C896" }}>{formatPKR(traceResult.txn.amount)}</div>
                </div>

                {traceResult.chain.length > 0 && (
                  <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #F59E0B33", marginBottom: 16 }}>
                    <div style={{ fontSize: 11, color: "#F59E0B", letterSpacing: 1.5, marginBottom: 14, fontWeight: 700 }}>FULL MONEY TRAIL</div>
                    {traceResult.chain.map((anc, i) => (
                      <div key={anc.id} style={{
                        background: "#060E1C", borderRadius: 10, padding: "12px 14px",
                        marginBottom: 8, border: "1px solid #F59E0B22", display: "flex", justifyContent: "space-between",
                      }}>
                        <div>
                          <div style={{ fontSize: 11, color: "#F59E0B", fontWeight: 700 }}>Level {i + 1} — {anc.id}</div>
                          <div style={{ fontSize: 11, color: "#4A6080" }}>{anc.sender} ({anc.senderAccNo}) → {anc.receiver} ({anc.receiverAccNo})</div>
                        </div>
                        <div style={{ color: "#F59E0B", fontWeight: 700 }}>{formatPKR(anc.amount)}</div>
                      </div>
                    ))}
                    <div style={{ background: "#0A1628", borderRadius: 10, padding: "12px 14px", border: "2px solid #1A6EF7", display: "flex", justifyContent: "space-between" }}>
                      <div style={{ fontSize: 11, color: "#1A6EF7", fontWeight: 700 }}>THIS — {traceResult.txn.id}</div>
                      <div style={{ color: "#00C896", fontWeight: 700 }}>{formatPKR(traceResult.txn.amount)}</div>
                    </div>
                  </div>
                )}

                {traceResult.descendants.length > 0 && (
                  <div style={{ background: "#0D1526", borderRadius: 18, padding: 24, border: "1px solid #00C89633" }}>
                    <div style={{ fontSize: 11, color: "#00C896", letterSpacing: 1.5, marginBottom: 14, fontWeight: 700 }}>
                      ALL SPLITS ({traceResult.descendants.length})
                    </div>
                    {traceResult.descendants.map(d => (
                      <div key={d.id} style={{
                        background: "#060E1C", borderRadius: 10, padding: "12px 14px",
                        marginBottom: 8, border: "1px solid #00C89622", display: "flex", justifyContent: "space-between",
                      }}>
                        <div>
                          <div style={{ fontSize: 12, color: "#00C896", fontWeight: 700 }}>{d.id}</div>
                          <div style={{ fontSize: 11, color: "#4A6080" }}>Parent: {d.parentId} · {d.receiver} ({d.receiverAccNo})</div>
                        </div>
                        <div style={{ color: "#00C896", fontWeight: 700 }}>{formatPKR(d.amount)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* NEW ACCOUNT MODAL */}
      {accModal && (
        <Modal onClose={() => setAccModal(false)} title="New Account">
          <FLabel>Account Holder Name *</FLabel>
          <FInput placeholder="e.g. Ali Ahmed" value={newAcc.holderName} onChange={e => setNewAcc(f => ({ ...f, holderName: e.target.value }))} />
          <FLabel>Account Number (blank chhodo = auto)</FLabel>
          <FInput placeholder="Auto-generate hoga" value={newAcc.accNumber} onChange={e => setNewAcc(f => ({ ...f, accNumber: e.target.value }))} />
          <FLabel>CNIC *</FLabel>
          <FInput placeholder="35202-1234567-1" value={newAcc.cnic} onChange={e => setNewAcc(f => ({ ...f, cnic: e.target.value }))} />
          <FLabel>Phone *</FLabel>
          <FInput placeholder="0300-1234567" value={newAcc.phone} onChange={e => setNewAcc(f => ({ ...f, phone: e.target.value }))} />
          <FLabel>Account Type</FLabel>
          <select value={newAcc.type} onChange={e => setNewAcc(f => ({ ...f, type: e.target.value }))} style={{
            width: "100%", background: "#0A1220", border: "1px solid #1A2840",
            borderRadius: 10, padding: "11px 14px", color: "#C8D8F0", fontSize: 14, outline: "none",
          }}>
            {ACC_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <FLabel>Opening Balance (Rs.)</FLabel>
          <FInput type="number" placeholder="0" value={newAcc.openingBalance} onChange={e => setNewAcc(f => ({ ...f, openingBalance: e.target.value }))} />
          <FLabel>Address (Optional)</FLabel>
          <FInput placeholder="House 123, Lahore" value={newAcc.address} onChange={e => setNewAcc(f => ({ ...f, address: e.target.value }))} />
          <button onClick={createAccount} style={{
            width: "100%", padding: 14, borderRadius: 12, marginTop: 16,
            background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
            border: "none", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
          }}>Create Account</button>
        </Modal>
      )}

      {/* EDIT ACCOUNT MODAL */}
      {editAccModal && (
        <Modal onClose={() => setEditAccModal(null)} title="Edit Account">
          <FLabel>Holder Name</FLabel>
          <FInput value={editAccModal.holderName} onChange={e => setEditAccModal(f => ({ ...f, holderName: e.target.value }))} />
          <FLabel>CNIC</FLabel>
          <FInput value={editAccModal.cnic} onChange={e => setEditAccModal(f => ({ ...f, cnic: e.target.value }))} />
          <FLabel>Phone</FLabel>
          <FInput value={editAccModal.phone} onChange={e => setEditAccModal(f => ({ ...f, phone: e.target.value }))} />
          <FLabel>Address</FLabel>
          <FInput value={editAccModal.address} onChange={e => setEditAccModal(f => ({ ...f, address: e.target.value }))} />
          <FLabel>Status</FLabel>
          <select value={editAccModal.status} onChange={e => setEditAccModal(f => ({ ...f, status: e.target.value }))} style={{
            width: "100%", background: "#0A1220", border: "1px solid #1A2840",
            borderRadius: 10, padding: "11px 14px", color: "#C8D8F0", fontSize: 14, outline: "none",
          }}>
            <option value="active">Active</option>
            <option value="blocked">Blocked</option>
          </select>
          <button onClick={saveEditAcc} style={{
            width: "100%", padding: 14, borderRadius: 12, marginTop: 16,
            background: "linear-gradient(135deg, #00C896, #009970)",
            border: "none", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
          }}>Save Changes</button>
        </Modal>
      )}

      {/* SPLIT MODAL */}
      {splitModal && (
        <Modal onClose={() => setSplitModal(null)} title={"Split: " + splitModal.id} subtitle={formatPKR(splitModal.amount)}>
          {splits.map((row, i) => (
            <div key={i} style={{ background: "#060E1C", borderRadius: 12, padding: 14, marginBottom: 10, border: "1px solid #1A2840" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <div style={{ fontSize: 12, color: "#1A6EF7", fontWeight: 700 }}>Split #{i + 1}</div>
                {splits.length > 1 && (
                  <button onClick={() => removeSplitRow(i)} style={{ background: "none", border: "none", color: "#FF4B6E", cursor: "pointer" }}>X</button>
                )}
              </div>
              <FLabel>To Account</FLabel>
              <AccSelect value={row.toAccId} onChange={e => updateSplit(i, "toAccId", e.target.value)}
                accounts={accounts} getBalance={getAccBalance} placeholder="-- Select Account --" />
              <FLabel>Amount (Rs.)</FLabel>
              <FInput type="number" placeholder="0" value={row.amount} onChange={e => updateSplit(i, "amount", e.target.value)} />
              <FLabel>Note</FLabel>
              <FInput placeholder="Optional" value={row.note} onChange={e => updateSplit(i, "note", e.target.value)} />
            </div>
          ))}
          <div style={{ fontSize: 13, color: "#4A6080", textAlign: "right", marginBottom: 12 }}>
            Total:{" "}
            <span style={{ fontWeight: 800, color: splits.reduce((s, r) => s + Number(r.amount || 0), 0) > splitModal.amount ? "#FF4B6E" : "#00C896" }}>
              {formatPKR(splits.reduce((s, r) => s + Number(r.amount || 0), 0))}
            </span>
            {" / "}{formatPKR(splitModal.amount)}
          </div>
          <button onClick={addSplitRow} style={{
            width: "100%", padding: 11, borderRadius: 10, marginBottom: 10,
            background: "transparent", border: "1px dashed #1A2840",
            color: "#4A6080", cursor: "pointer", fontSize: 13, fontWeight: 600,
          }}>+ Add Split</button>
          <button onClick={executeSplit} style={{
            width: "100%", padding: 14, borderRadius: 12,
            background: "linear-gradient(135deg, #1A6EF7, #0A4ACF)",
            border: "none", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer",
          }}>Confirm Split</button>
        </Modal>
      )}
    </div>
  );
}

function AccSelect({ value, onChange, accounts, getBalance, exclude, placeholder }) {
  return (
    <select value={value} onChange={onChange} style={{
      width: "100%", background: "#0A1220", border: "1px solid #1A2840",
      borderRadius: 10, padding: "11px 14px", color: value ? "#C8D8F0" : "#2A4060",
      fontSize: 14, outline: "none",
    }}>
      <option value="">{placeholder}</option>
      {accounts.filter(a => a.id !== exclude).map(a => (
        <option key={a.id} value={a.id}>
          {a.holderName} — {a.accNumber} (Rs. {Number(getBalance(a.id)).toLocaleString("en-PK")})
        </option>
      ))}
    </select>
  );
}

function TxnRow({ tx, txns, onClick }) {
  const splitCount = txns.filter(t => t.parentId === tx.id).length;
  return (
    <div className="txnrow" onClick={onClick} style={{
      background: "#0D1526", borderRadius: 12, padding: "14px 16px",
      marginBottom: 10, border: "1px solid #1A2840", cursor: "pointer",
      display: "flex", justifyContent: "space-between", alignItems: "center",
      transition: "background 0.15s",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        <div style={{
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          background: tx.parentId ? "#F59E0B22" : "#1A6EF722",
          display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16,
        }}>
          {tx.parentId ? "↗" : "💸"}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: "#C8D8F0" }}>{tx.id}</div>
          <div style={{ fontSize: 11, color: "#2A4060", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {tx.sender} ({tx.senderAccNo}) → {tx.receiver} ({tx.receiverAccNo})
            {splitCount > 0 ? <span style={{ color: "#F59E0B", marginLeft: 6 }}>{splitCount} splits</span> : null}
          </div>
          <div style={{ fontSize: 10, color: "#1A3060" }}>{tx.createdAt}</div>
        </div>
      </div>
      <div style={{ fontWeight: 800, fontSize: 14, color: "#00C896", flexShrink: 0, marginLeft: 8 }}>{formatPKR(tx.amount)}</div>
    </div>
  );
}

function InfoChip({ label, val, color }) {
  return (
    <div style={{ background: "#060E1C", borderRadius: 8, padding: "8px 10px" }}>
      <div style={{ fontSize: 9, color: "#2A4060", marginBottom: 2 }}>{label.toUpperCase()}</div>
      <div style={{ fontSize: 12, fontWeight: 700, color }}>{val}</div>
    </div>
  );
}

function Modal({ onClose, title, subtitle, children }) {
  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
      zIndex: 1000, padding: 16,
    }}>
      <div style={{
        background: "#0D1526", borderRadius: "20px 20px 0 0",
        padding: 24, width: "100%", maxWidth: 640, maxHeight: "88vh", overflowY: "auto",
        border: "1px solid #1A2840",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: "#E8F0FF" }}>{title}</div>
            {subtitle ? <div style={{ fontSize: 12, color: "#2A5090" }}>{subtitle}</div> : null}
          </div>
          <button onClick={onClose} style={{
            background: "none", border: "1px solid #1A2840", borderRadius: 8,
            color: "#4A6080", padding: "6px 12px", cursor: "pointer",
          }}>X</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FLabel({ children }) {
  return <div style={{ fontSize: 11, color: "#2A5090", fontWeight: 600, letterSpacing: 0.8, marginBottom: 6, marginTop: 12 }}>{children}</div>;
}

function FInput({ style, ...props }) {
  return (
    <input {...props} style={{
      width: "100%", background: "#0A1220", border: "1px solid #1A2840",
      borderRadius: 10, padding: "11px 14px", color: "#C8D8F0",
      fontSize: 14, outline: "none", transition: "border 0.2s", boxSizing: "border-box", ...style,
    }} />
  );
}

function Styles() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');
      * { box-sizing: border-box; }
      @keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
      @keyframes slideIn { from { opacity:0; transform:translateX(20px); } to { opacity:1; transform:translateX(0); } }
      .txnrow:hover { background: #111D30 !important; }
      input::placeholder { color: #2A3A55; }
      input:focus { border-color: #1A6EF7 !important; }
      select option { background: #0D1526; }
      ::-webkit-scrollbar { width: 4px; }
      ::-webkit-scrollbar-track { background: #060A14; }
      ::-webkit-scrollbar-thumb { background: #1A2840; border-radius: 4px; }
    `}</style>
  );
}
