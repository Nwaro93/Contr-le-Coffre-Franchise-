import {
  Check,
  Download,
  Eye,
  KeyRound,
  LogOut,
  Power,
  RefreshCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRound,
} from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { useEffect, useMemo, useState } from "react";

import * as api from "./api";
import {
  VALEURS_BILLETS,
  VALEURS_PIECES,
  VALEURS_ROULEAUX,
  calcBillets,
  calcPieces,
  calcRouleaux,
  money,
  todayIsoDate,
} from "./domain/cash";
import "./main.css";
import type { AuditPayload, AuditRecord, CreateUserPayload, UserRecord, UserSession } from "./types";

const statuts = ["Directeur", "Assistant Manager", "Superviseur", "Responsable de service"];

function emptyQuantities(values: Record<string, number>) {
  return Object.fromEntries(Object.keys(values).map((key) => [key, 0]));
}

function NumberInput({
  value,
  onChange,
  min = 0,
  step = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
}) {
  return (
    <input
      className="compact-input numeric"
      min={min}
      step={step}
      type="number"
      value={Number.isFinite(value) ? value : 0}
      onChange={(event) => onChange(Number(event.target.value))}
    />
  );
}

function DenominationTable({
  title,
  quantities,
  values,
  quantityLabel,
  onChange,
}: {
  title: string;
  quantities: Record<string, number>;
  values: Record<string, number>;
  quantityLabel: string;
  onChange: (denomination: string, value: number) => void;
}) {
  const total = useMemo(
    () =>
      Object.entries(values).reduce(
        (sum, [denomination, amount]) => sum + (quantities[denomination] ?? 0) * amount,
        0,
      ),
    [quantities, values],
  );

  return (
    <section className="money-section">
      <h2 className="section-title">{title}</h2>
      <div className="denom-table">
        <div className="denom-row denom-head">
          <span>DENOMINATION</span>
          <span>{quantityLabel}</span>
          <span className="numeric">SOUS-TOTAL</span>
        </div>
        {Object.entries(values).map(([denomination, amount]) => (
          <div className="denom-row" key={denomination}>
            <span className="denom-name">{denomination}</span>
            <NumberInput
              value={quantities[denomination] ?? 0}
              onChange={(value) => onChange(denomination, value)}
            />
            <span className="subtotal">{money((quantities[denomination] ?? 0) * amount)}</span>
          </div>
        ))}
      </div>
      <div className="section-total">
        <span>Total {title}</span>
        <strong>{money(total)}</strong>
      </div>
    </section>
  );
}

function Login({ onLogin }: { onLogin: (session: UserSession) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await api.login(email, password);
      onLogin(result.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connexion impossible");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark">KFC</div>
        <h1>Controle Coffre</h1>
        <p>Connexion securisee a la nouvelle application Workers.</p>
        <div className="form-stack">
          <label className="field">
            <span>Email</span>
            <input value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="field">
            <span>Mot de passe</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button className="button primary" disabled={loading} type="submit">
            <Check size={18} />
            Se connecter
          </button>
        </div>
        {error ? <div className="notice">{error}</div> : null}
      </form>
    </main>
  );
}

function AdminUsersPanel({
  users,
  loading,
  error,
  onCreateUser,
  onToggleUser,
  onChangePassword,
  onRefresh,
}: {
  users: UserRecord[];
  loading: boolean;
  error: string;
  onCreateUser: (payload: CreateUserPayload) => Promise<void>;
  onToggleUser: (user: UserRecord) => Promise<void>;
  onChangePassword: (user: UserRecord, password: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "user">("user");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>({});
  const [updatingUserId, setUpdatingUserId] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError("");

    if (!email.trim() || !password) {
      setFormError("Email et mot de passe sont obligatoires.");
      return;
    }

    setSubmitting(true);
    try {
      await onCreateUser({ email, password, role });
      setEmail("");
      setPassword("");
      setRole("user");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Creation utilisateur impossible");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitPassword(user: UserRecord) {
    const nextPassword = passwordDrafts[user.id] ?? "";
    setFormError("");

    if (nextPassword.length < 8) {
      setFormError("Le nouveau mot de passe doit contenir au moins 8 caracteres.");
      return;
    }

    setUpdatingUserId(user.id);
    try {
      await onChangePassword(user, nextPassword);
      setPasswordDrafts((current) => ({ ...current, [user.id]: "" }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Modification du mot de passe impossible");
    } finally {
      setUpdatingUserId("");
    }
  }

  return (
    <section className="panel admin-panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Utilisateurs</h2>
          <div className="panel-subtitle">Creation et activation des comptes applicatifs.</div>
        </div>
        <button className="button" disabled={loading} type="button" onClick={onRefresh}>
          <RefreshCcw size={17} />
          Actualiser
        </button>
      </div>

      <form className="admin-form" onSubmit={submit}>
        <label className="field">
          <span>Email</span>
          <input value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          <span>Mot de passe temporaire</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Role</span>
          <select value={role} onChange={(event) => setRole(event.target.value as "admin" | "user")}>
            <option value="user">Utilisateur</option>
            <option value="admin">Administrateur</option>
          </select>
        </label>
        <button className="button primary" disabled={submitting} type="submit">
          <UserPlus size={18} />
          Creer
        </button>
      </form>

      {formError ? <div className="notice inline-notice">{formError}</div> : null}
      {error ? <div className="notice inline-notice">{error}</div> : null}

      <div className="table-wrap">
        {users.length ? (
          <table>
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Statut</th>
                <th>Cree par</th>
                <th>Creation</th>
                <th>Nouveau mot de passe</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>
                    <span className={`role-badge ${user.role === "admin" ? "admin" : ""}`}>
                      {user.role === "admin" ? <ShieldCheck size={15} /> : <UserRound size={15} />}
                      {user.role === "admin" ? "Admin" : "Utilisateur"}
                    </span>
                  </td>
                  <td>
                    <span className={`state-badge ${user.active ? "active" : ""}`}>
                      {user.active ? "Actif" : "Inactif"}
                    </span>
                  </td>
                  <td>{user.createdBy}</td>
                  <td>{user.createdAt}</td>
                  <td>
                    {user.source === "secret" ? (
                      <span className="muted">Gere via Cloudflare</span>
                    ) : (
                      <input
                        className="password-reset-input"
                        placeholder="8 caracteres min."
                        type="password"
                        value={passwordDrafts[user.id] ?? ""}
                        onChange={(event) =>
                          setPasswordDrafts((current) => ({
                            ...current,
                            [user.id]: event.target.value,
                          }))
                        }
                      />
                    )}
                  </td>
                  <td>
                    {user.source === "secret" ? (
                      <span className="muted">Secret Cloudflare</span>
                    ) : (
                      <div className="row-actions">
                        <button
                          className="button"
                          disabled={updatingUserId === user.id}
                          type="button"
                          onClick={() => submitPassword(user)}
                        >
                          <KeyRound size={16} />
                          Modifier MDP
                        </button>
                        <button className="button" type="button" onClick={() => onToggleUser(user)}>
                          <Power size={16} />
                          {user.active ? "Desactiver" : "Activer"}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            {loading ? "Chargement des utilisateurs..." : "Aucun utilisateur cree pour le moment."}
          </div>
        )}
      </div>
    </section>
  );
}

export default function App() {
  const [session, setSession] = useState<UserSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [audits, setAudits] = useState<AuditRecord[]>([]);
  const [auditsLoading, setAuditsLoading] = useState(false);
  const [auditsError, setAuditsError] = useState("");
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");
  const [message, setMessage] = useState("");
  const [restaurant, setRestaurant] = useState("KFC PARIS OPERA");
  const [auditDate, setAuditDate] = useState(todayIsoDate());
  const [controleur, setControleur] = useState("");
  const [statut, setStatut] = useState(statuts[0]);
  const [temoin, setTemoin] = useState("");
  const [commentaire, setCommentaire] = useState("");
  const [cible, setCible] = useState(1800);
  const [billets, setBillets] = useState(emptyQuantities(VALEURS_BILLETS));
  const [rouleaux, setRouleaux] = useState(emptyQuantities(VALEURS_ROULEAUX));
  const [pieces, setPieces] = useState(emptyQuantities(VALEURS_PIECES));
  const [petiteCaisseEspeces, setPetiteCaisseEspeces] = useState(0);
  const [factures, setFactures] = useState([0, 0, 0, 0, 0]);
  const [caissons60, setCaissons60] = useState(0);
  const [caissons80, setCaissons80] = useState(0);
  const [caissons100, setCaissons100] = useState(0);
  const [caissonLibre, setCaissonLibre] = useState(0);

  const totals = useMemo(() => {
    const totalBillets = calcBillets(billets);
    const totalRouleaux = calcRouleaux(rouleaux);
    const totalPieces = calcPieces(pieces);
    const fond = totalBillets + totalRouleaux + totalPieces;
    const petiteCaisse = petiteCaisseEspeces + factures.reduce((sum, value) => sum + value, 0);
    const caissons = caissons60 * 60 + caissons80 * 80 + caissons100 * 100 + caissonLibre;
    const constate = fond + petiteCaisse + caissons;
    return {
      billets: totalBillets,
      rouleaux: totalRouleaux,
      pieces: totalPieces,
      fond,
      petiteCaisse,
      caissons,
      constate,
      ecart: constate - cible,
    };
  }, [
    billets,
    caissonLibre,
    caissons100,
    caissons60,
    caissons80,
    cible,
    factures,
    petiteCaisseEspeces,
    pieces,
    rouleaux,
  ]);

  useEffect(() => {
    api
      .getSession()
      .then((result) => setSession(result.session))
      .catch(() => setSession(null))
      .finally(() => setSessionChecked(true));
  }, []);

  useEffect(() => {
    if (!session) {
      setAudits([]);
      setUsers([]);
      return;
    }

    if (session.role === "admin") {
      void refreshAudits();
      void refreshUsers();
    }
  }, [session]);

  async function refreshAudits() {
    setAuditsLoading(true);
    setAuditsError("");
    try {
      const result = await api.listAudits();
      setAudits(result.audits);
    } catch (err) {
      setAudits([]);
      setAuditsError(err instanceof Error ? err.message : "Historique indisponible");
    } finally {
      setAuditsLoading(false);
    }
  }

  async function refreshUsers() {
    setUsersLoading(true);
    setUsersError("");
    try {
      const result = await api.listUsers();
      setUsers(result.users);
    } catch (err) {
      setUsers([]);
      setUsersError(err instanceof Error ? err.message : "Utilisateurs indisponibles");
    } finally {
      setUsersLoading(false);
    }
  }

  function setQuantity(
    setter: Dispatch<SetStateAction<Record<string, number>>>,
    denomination: string,
    value: number,
  ) {
    setter((current) => ({ ...current, [denomination]: Math.max(0, value) }));
  }

  function resetForm() {
    setBillets(emptyQuantities(VALEURS_BILLETS));
    setRouleaux(emptyQuantities(VALEURS_ROULEAUX));
    setPieces(emptyQuantities(VALEURS_PIECES));
    setPetiteCaisseEspeces(0);
    setFactures([0, 0, 0, 0, 0]);
    setCaissons60(0);
    setCaissons80(0);
    setCaissons100(0);
    setCaissonLibre(0);
    setCommentaire("");
    setMessage("");
  }

  function buildPayload(): AuditPayload {
    return {
      restaurant,
      auditDate,
      controleur,
      statut,
      temoin,
      commentaire,
      cible,
      billets,
      rouleaux,
      pieces,
      petiteCaisseEspeces,
      factures,
      caissons60,
      caissons80,
      caissons100,
      caissonLibre,
      totals,
    };
  }

  async function persistAudit() {
    if (!restaurant || !controleur || !temoin) {
      setMessage("Restaurant, controleur et temoin sont obligatoires.");
      return;
    }

    const result = await api.saveAudit(buildPayload());
    if (session?.role === "admin") {
      setAudits((current) => [result.audit, ...current]);
    }
    setMessage("Controle sauvegarde.");
  }

  async function removeAudit(id: string) {
    await api.deleteAudit(id);
    setAudits((current) => current.filter((audit) => audit.id !== id));
  }

  async function signOut() {
    await api.logout();
    setSession(null);
  }

  async function createUser(payload: CreateUserPayload) {
    const result = await api.createUser(payload);
    setUsers((current) => [result.user, ...current]);
    setMessage(`Utilisateur ${result.user.email} cree.`);
  }

  async function toggleUser(user: UserRecord) {
    const result = await api.updateUser(user.id, { active: !user.active });
    setUsers((current) => current.map((item) => (item.id === user.id ? result.user : item)));
    setMessage(`Utilisateur ${result.user.active ? "active" : "desactive"}.`);
  }

  async function changeUserPassword(user: UserRecord, password: string) {
    const result = await api.updateUser(user.id, { password });
    setUsers((current) => current.map((item) => (item.id === user.id ? result.user : item)));
    setMessage(`Mot de passe modifie pour ${result.user.email}.`);
  }

  if (!sessionChecked) {
    return <main className="login-screen">Chargement...</main>;
  }

  if (!session) {
    return <Login onLogin={setSession} />;
  }

  const isBalanced = Math.abs(totals.ecart) < 0.01;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">KFC</div>
          <div className="brand-title">Controle Coffre</div>
        </div>
        <div className="topbar-controls">
          <label className="field">
            <span>Restaurant</span>
            <input value={restaurant} onChange={(event) => setRestaurant(event.target.value)} />
          </label>
          <label className="field">
            <span>Date du controle</span>
            <input
              type="date"
              value={auditDate}
              onChange={(event) => setAuditDate(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Cible</span>
            <NumberInput step={100} value={cible} onChange={setCible} />
          </label>
        </div>
        <div className="user-chip">
          <div className="avatar">
            <UserRound size={18} />
          </div>
          <div>
            <strong>{session.role === "admin" ? "Admin" : "Utilisateur"}</strong>
            <div>{session.email}</div>
          </div>
          <button className="button" type="button" onClick={signOut}>
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <main className="page">
        <div className="workspace">
          <section className="panel">
            <div className="panel-header">
              <h1 className="panel-title">Especes coffre</h1>
            </div>
            <div className="money-grid">
              <DenominationTable
                quantities={billets}
                quantityLabel="QUANTITE"
                title="Billets"
                values={VALEURS_BILLETS}
                onChange={(denomination, value) => setQuantity(setBillets, denomination, value)}
              />
              <DenominationTable
                quantities={rouleaux}
                quantityLabel="NB ROUL."
                title="Rouleaux"
                values={VALEURS_ROULEAUX}
                onChange={(denomination, value) => setQuantity(setRouleaux, denomination, value)}
              />
              <DenominationTable
                quantities={pieces}
                quantityLabel="QUANTITE"
                title="Pieces en vrac"
                values={VALEURS_PIECES}
                onChange={(denomination, value) => setQuantity(setPieces, denomination, value)}
              />
            </div>
          </section>

          <aside className="side-stack">
            <section className="panel side-panel">
              <h2 className="section-title">Informations</h2>
              <label className="field">
                <span>Controleur</span>
                <input value={controleur} onChange={(event) => setControleur(event.target.value)} />
              </label>
              <label className="field">
                <span>Statut</span>
                <select value={statut} onChange={(event) => setStatut(event.target.value)}>
                  {statuts.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Temoin</span>
                <input value={temoin} onChange={(event) => setTemoin(event.target.value)} />
              </label>
              <label className="field">
                <span>Commentaire</span>
                <textarea
                  value={commentaire}
                  onChange={(event) => setCommentaire(event.target.value)}
                />
              </label>
            </section>

            <section className="panel side-panel">
              <h2 className="section-title">Petite Caisse</h2>
              <div className="line-input">
                <label>Especes</label>
                <NumberInput
                  step={5}
                  value={petiteCaisseEspeces}
                  onChange={setPetiteCaisseEspeces}
                />
              </div>
              {factures.map((facture, index) => (
                <div className="line-input" key={index}>
                  <label>Facture {index + 1}</label>
                  <NumberInput
                    step={1}
                    value={facture}
                    onChange={(value) =>
                      setFactures((current) =>
                        current.map((item, itemIndex) => (itemIndex === index ? value : item)),
                      )
                    }
                  />
                </div>
              ))}
              <div className="side-total">
                <span>Total Petite Caisse</span>
                <strong>{money(totals.petiteCaisse)}</strong>
              </div>
            </section>

            <section className="panel side-panel">
              <h2 className="section-title">Caissons</h2>
              <div className="line-input">
                <label>Caissons 60 EUR</label>
                <NumberInput value={caissons60} onChange={setCaissons60} />
              </div>
              <div className="line-input">
                <label>Caissons 80 EUR</label>
                <NumberInput value={caissons80} onChange={setCaissons80} />
              </div>
              <div className="line-input">
                <label>Caissons 100 EUR</label>
                <NumberInput value={caissons100} onChange={setCaissons100} />
              </div>
              <div className="line-input">
                <label>Montant libre</label>
                <NumberInput step={10} value={caissonLibre} onChange={setCaissonLibre} />
              </div>
              <div className="side-total">
                <span>Total Caissons</span>
                <strong>{money(totals.caissons)}</strong>
              </div>
            </section>
          </aside>
        </div>

        <section className="summary-bar">
          <div>
            <div className="metric-label">TOTAL CONSTATE</div>
            <div className="metric-value">{money(totals.constate)}</div>
          </div>
          <div>
            <div className="metric-label">CIBLE</div>
            <div className="metric-value">{money(cible)}</div>
          </div>
          <div>
            <div className="metric-label">ECART</div>
            <div className={`metric-value ${totals.ecart >= 0 ? "positive" : "negative"}`}>
              {money(totals.ecart)}
            </div>
          </div>
          <div>
            <div className="metric-label">STATUT</div>
            <span className={`status-pill ${isBalanced ? "" : "warning"}`}>
              <Check size={16} />
              {isBalanced ? "EQUILIBRE" : "ECART"}
            </span>
          </div>
          <div className="actions">
            <button className="button primary" type="button" onClick={persistAudit}>
              <Save size={18} />
              Valider
            </button>
            <button className="button" type="button" onClick={() => window.print()}>
              <Download size={18} />
              Generer PDF
            </button>
            <button className="button" type="button" onClick={resetForm}>
              <RefreshCcw size={18} />
              Reinitialiser
            </button>
          </div>
        </section>
        {message ? <div className={message.includes("obligatoires") ? "notice" : "toast"}>{message}</div> : null}

        {session.role === "admin" ? (
          <section className="panel history">
            <div className="history-header">
              <div>
                <h2 className="panel-title">Historique des controles</h2>
                <div className="panel-subtitle">
                  {audits.length} controle{audits.length > 1 ? "s" : ""} enregistre
                  {audits.length > 1 ? "s" : ""}
                </div>
              </div>
              <button className="button" disabled={auditsLoading} type="button" onClick={refreshAudits}>
                <RefreshCcw size={17} />
                Actualiser
              </button>
            </div>
            {auditsError ? <div className="notice inline-notice">{auditsError}</div> : null}
            <div className="table-wrap">
              {audits.length ? (
                <table>
                  <thead>
                    <tr>
                      <th>Date controle</th>
                      <th>Enregistre le</th>
                      <th>Restaurant</th>
                      <th>Temoin</th>
                      <th>Cible</th>
                      <th>Total constate</th>
                      <th>Ecart</th>
                      <th>Controle par</th>
                      <th>Compte</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audits.map((audit) => (
                      <tr key={audit.id}>
                        <td>{audit.auditDate}</td>
                        <td>{audit.createdAt}</td>
                        <td>{audit.restaurant}</td>
                        <td>{audit.temoin}</td>
                        <td>{money(audit.cible)}</td>
                        <td>{money(audit.totals.constate)}</td>
                        <td className={audit.totals.ecart >= 0 ? "positive" : "negative"}>
                          {money(audit.totals.ecart)}
                        </td>
                        <td>{audit.controleur}</td>
                        <td>{audit.createdBy}</td>
                        <td>
                          <button className="button" type="button" onClick={() => window.print()}>
                            <Eye size={16} />
                          </button>
                          <button
                            className="button danger"
                            type="button"
                            onClick={() => removeAudit(audit.id)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty-state">
                  {auditsLoading ? "Chargement de l'historique..." : "Aucun controle sauvegarde pour le moment."}
                </div>
              )}
            </div>
          </section>
        ) : null}

        {session.role === "admin" ? (
          <AdminUsersPanel
            error={usersError}
            loading={usersLoading}
            users={users}
            onCreateUser={createUser}
            onChangePassword={changeUserPassword}
            onRefresh={refreshUsers}
            onToggleUser={toggleUser}
          />
        ) : null}
      </main>
    </div>
  );
}
