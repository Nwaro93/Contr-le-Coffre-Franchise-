import {
  ArrowLeftRight,
  Bell,
  CalendarDays,
  Calculator,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Eye,
  KeyRound,
  LogOut,
  MapPin,
  Menu,
  MoreVertical,
  PencilLine,
  Power,
  RefreshCcw,
  Save,
  ShieldCheck,
  Target,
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

function formatDenomination(kind: string, denomination: string) {
  return `${kind} ${denomination.replace("EUR", "EUR")}`;
}

function DenominationsPanel({
  billets,
  rouleaux,
  pieces,
  onBilletChange,
  onRouleauChange,
  onPieceChange,
}: {
  billets: Record<string, number>;
  rouleaux: Record<string, number>;
  pieces: Record<string, number>;
  onBilletChange: (denomination: string, value: number) => void;
  onRouleauChange: (denomination: string, value: number) => void;
  onPieceChange: (denomination: string, value: number) => void;
}) {
  const rows = [
    ...Object.entries(VALEURS_BILLETS).map(([denomination, amount]) => ({
      id: `billet-${denomination}`,
      denomination,
      label: formatDenomination("Billets", denomination),
      amount,
      quantity: billets[denomination] ?? 0,
      onChange: onBilletChange,
    })),
    ...Object.entries(VALEURS_ROULEAUX).map(([denomination, amount]) => ({
      id: `rouleau-${denomination}`,
      denomination,
      label: formatDenomination("Rouleaux", denomination),
      amount,
      quantity: rouleaux[denomination] ?? 0,
      onChange: onRouleauChange,
    })),
    ...Object.entries(VALEURS_PIECES).map(([denomination, amount]) => ({
      id: `piece-${denomination}`,
      denomination,
      label: formatDenomination("Pieces", denomination),
      amount,
      quantity: pieces[denomination] ?? 0,
      onChange: onPieceChange,
    })),
  ];

  const total = rows.reduce((sum, row) => sum + row.quantity * row.amount, 0);
  return (
    <section className="panel denomination-panel">
      <div className="panel-heading-line">
        <h1 className="panel-title">Denominations</h1>
      </div>
      <div className="denom-table unified-denom-table">
        <div className="denom-row denom-head">
          <span>DENOMINATION</span>
          <span>VALEUR</span>
          <span>QUANTITE</span>
          <span className="numeric">SOUS-TOTAL</span>
        </div>
        {rows.map((row) => (
          <div className="denom-row" key={row.id}>
            <span className="denom-name">{row.label}</span>
            <span>{money(row.amount)}</span>
            <NumberInput
              value={row.quantity}
              onChange={(value) => row.onChange(row.denomination, value)}
            />
            <span className="subtotal">{money(row.quantity * row.amount)}</span>
          </div>
        ))}
      </div>
      <div className="section-total">
        <span>Total especes</span>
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
  const [createOpen, setCreateOpen] = useState(false);
  const [passwordUserId, setPasswordUserId] = useState("");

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
      setCreateOpen(false);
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
    <section className="panel admin-panel bottom-panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Utilisateurs</h2>
        </div>
        <div className="panel-actions">
          <button className="button icon-button" disabled={loading} type="button" onClick={onRefresh}>
            <RefreshCcw size={17} />
          </button>
          <button className="button create-user-button" type="button" onClick={() => setCreateOpen((open) => !open)}>
            <UserPlus size={17} />
            Creer utilisateur
          </button>
        </div>
      </div>

      {createOpen ? (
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
      ) : null}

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
                <th>Derniere connexion</th>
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
                    <span className={`state-badge ${user.active ? "active" : "inactive"}`}>
                      {user.active ? "Actif" : "Inactif"}
                    </span>
                  </td>
                  <td>{user.createdAt}</td>
                  <td>
                    {user.source === "secret" ? (
                      <span className="muted">Secret Cloudflare</span>
                    ) : (
                      <div className="row-actions user-row-actions">
                        <button className="button" type="button" onClick={() => onToggleUser(user)}>
                          <Power size={16} />
                          {user.active ? "Desactiver" : "Activer"}
                        </button>
                        <button
                          className="button password-trigger"
                          type="button"
                          onClick={() => setPasswordUserId((current) => (current === user.id ? "" : user.id))}
                        >
                          <KeyRound size={16} />
                          Nouveau mot de passe
                        </button>
                        {passwordUserId === user.id ? (
                          <input
                            aria-label={`Nouveau mot de passe pour ${user.email}`}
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
                        ) : null}
                        <button
                          className="button"
                          disabled={updatingUserId === user.id}
                          type="button"
                          onClick={() => submitPassword(user)}
                        >
                          <PencilLine size={16} />
                          Modifier MDP
                        </button>
                        <button className="button icon-button" type="button">
                          <MoreVertical size={17} />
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
  const [openingTime, setOpeningTime] = useState("08:30");
  const [closingTime, setClosingTime] = useState("23:15");
  const [cashEntries, setCashEntries] = useState(0);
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
  const deviationAuditCount =
    session.role === "admin"
      ? audits.reduce((count, audit) => count + (Math.abs(audit.totals.ecart) > 5 ? 1 : 0), 0)
      : 0;
  const deviationAuditLabel = `${deviationAuditCount} controle${
    deviationAuditCount > 1 ? "s" : ""
  } avec un ecart superieur a 5 euros`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-word">KFC</div>
          <div className="brand-separator" />
          <button className="nav-icon-button" type="button">
            <Menu size={22} />
          </button>
          <div className="brand-title">Controle Coffre</div>
        </div>
        <div className="topbar-controls">
          <label className="toolbar-field restaurant-field">
            <MapPin size={18} />
            <input value={restaurant} onChange={(event) => setRestaurant(event.target.value)} />
            <ChevronDown size={16} />
          </label>
          <label className="toolbar-field">
            <CalendarDays size={18} />
            <input
              type="date"
              value={auditDate}
              onChange={(event) => setAuditDate(event.target.value)}
            />
            <ChevronDown size={16} />
          </label>
          <div className="target-chip">
            <span>Cible du jour</span>
            <NumberInput step={100} value={cible} onChange={setCible} />
          </div>
        </div>
        <div className="user-chip">
          <button
            aria-label={deviationAuditLabel}
            className={`bell-button ${deviationAuditCount > 0 ? "has-alerts" : "is-clear"}`}
            title={deviationAuditLabel}
            type="button"
          >
            <Bell size={20} />
            <span>{deviationAuditCount}</span>
          </button>
          <div className="avatar">
            <UserRound size={18} />
          </div>
          <div>
            <strong>{session.role === "admin" ? "Admin" : "Utilisateur"}</strong>
            <div>{session.role === "admin" ? "Administrateur" : session.email}</div>
          </div>
          <button className="nav-icon-button" type="button" onClick={signOut}>
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <main className="page">
        <div className="workspace">
          <DenominationsPanel
            billets={billets}
            pieces={pieces}
            rouleaux={rouleaux}
            onBilletChange={(denomination, value) => setQuantity(setBillets, denomination, value)}
            onPieceChange={(denomination, value) => setQuantity(setPieces, denomination, value)}
            onRouleauChange={(denomination, value) => setQuantity(setRouleaux, denomination, value)}
          />

          <aside className="side-stack">
            <section className="panel side-panel">
              <h2 className="section-title">Informations</h2>
              <label className="field">
                <span>Responsable de caisse</span>
                <input value={controleur} onChange={(event) => setControleur(event.target.value)} />
              </label>
              <label className="field">
                <span>Fonction</span>
                <select value={statut} onChange={(event) => setStatut(event.target.value)}>
                  {statuts.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Ouverture du coffre</span>
                <input type="time" value={openingTime} onChange={(event) => setOpeningTime(event.target.value)} />
              </label>
              <label className="field">
                <span>Fermeture du coffre</span>
                <input type="time" value={closingTime} onChange={(event) => setClosingTime(event.target.value)} />
              </label>
              <label className="field">
                <span>Nombre d'entrees caisse</span>
                <NumberInput value={cashEntries} onChange={setCashEntries} />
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
              <div className="amount-line">
                <label>Montant constate</label>
                <div className="currency-input">
                  <NumberInput
                    step={5}
                    value={petiteCaisseEspeces}
                    onChange={setPetiteCaisseEspeces}
                  />
                  <span>EUR</span>
                </div>
              </div>
              <details className="sub-details">
                <summary>Factures</summary>
                {factures.map((facture, index) => (
                  <div className="line-input compact-line" key={index}>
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
              </details>
              <div className="side-total">
                <span>Total Petite Caisse</span>
                <strong>{money(totals.petiteCaisse)}</strong>
              </div>
            </section>

            <section className="panel side-panel">
              <h2 className="section-title">Caissons</h2>
              <div className="mini-table">
                <div className="mini-row mini-head">
                  <span>Caisson</span>
                  <span>Montant constate</span>
                  <span>Commentaire</span>
                </div>
                <div className="mini-row">
                  <span>Caisson 60</span>
                  <div className="currency-input">
                    <NumberInput value={caissons60} onChange={setCaissons60} />
                    <span>u</span>
                  </div>
                  <input placeholder="Optionnel" />
                </div>
                <div className="mini-row">
                  <span>Caisson 80</span>
                  <div className="currency-input">
                    <NumberInput value={caissons80} onChange={setCaissons80} />
                    <span>u</span>
                  </div>
                  <input placeholder="Optionnel" />
                </div>
                <div className="mini-row">
                  <span>Caisson 100</span>
                  <div className="currency-input">
                    <NumberInput value={caissons100} onChange={setCaissons100} />
                    <span>u</span>
                  </div>
                  <input placeholder="Optionnel" />
                </div>
                <div className="mini-row">
                  <span>Montant libre</span>
                  <div className="currency-input">
                    <NumberInput step={10} value={caissonLibre} onChange={setCaissonLibre} />
                    <span>EUR</span>
                  </div>
                  <input placeholder="Optionnel" />
                </div>
              </div>
              <div className="side-total">
                <span>Total Caissons</span>
                <strong>{money(totals.caissons)}</strong>
              </div>
            </section>
          </aside>
        </div>

        <section className="summary-bar">
          <div className="metric-card">
            <Calculator size={30} />
            <div>
              <div className="metric-label">Total constate</div>
              <div className="metric-value">{money(totals.constate)}</div>
            </div>
          </div>
          <div className="metric-card">
            <Target size={32} />
            <div>
              <div className="metric-label">Cible</div>
              <div className="metric-value">{money(cible)}</div>
            </div>
          </div>
          <div className="metric-card">
            <ArrowLeftRight size={30} />
            <div>
              <div className="metric-label">Ecart</div>
              <div className={`metric-value ${totals.ecart >= 0 ? "positive" : "negative"}`}>
                {money(totals.ecart)}
              </div>
            </div>
          </div>
          <div className="metric-card status-card">
            <ClipboardList size={31} />
            <div>
              <div className="metric-label">Statut</div>
              <span className={`status-pill ${isBalanced ? "" : "warning"}`}>
                {isBalanced ? "Valide" : totals.ecart < 0 ? "Ecart negatif" : "Ecart positif"}
              </span>
            </div>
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
          <div className="admin-dashboard-grid">
            <section className="panel history bottom-panel">
              <div className="panel-header">
                <div>
                  <h2 className="panel-title">Historique des controles</h2>
                </div>
                <button className="button icon-button" disabled={auditsLoading} type="button" onClick={refreshAudits}>
                  <RefreshCcw size={17} />
                </button>
              </div>
              {auditsError ? <div className="notice inline-notice">{auditsError}</div> : null}
              <div className="table-wrap">
                {audits.length ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Responsable</th>
                        <th>Total constate</th>
                        <th>Cible</th>
                        <th>Ecart</th>
                        <th>Statut</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audits.map((audit) => {
                        const balancedAudit = Math.abs(audit.totals.ecart) < 0.01;
                        return (
                          <tr key={audit.id}>
                            <td>{audit.createdAt}</td>
                            <td>{audit.controleur || audit.createdBy}</td>
                            <td>{money(audit.totals.constate)}</td>
                            <td>{money(audit.cible)}</td>
                            <td className={audit.totals.ecart >= 0 ? "positive" : "negative"}>
                              {money(audit.totals.ecart)}
                            </td>
                            <td>
                              <span className={`state-badge ${balancedAudit ? "active" : "warning"}`}>
                                {balancedAudit ? "Valide" : "Ecart"}
                              </span>
                            </td>
                            <td>
                              <div className="row-actions">
                                <button className="button icon-button" type="button" onClick={() => window.print()}>
                                  <Eye size={16} />
                                </button>
                                <button className="button icon-button" type="button" onClick={() => window.print()}>
                                  <Download size={16} />
                                </button>
                                <button
                                  className="button icon-button danger"
                                  type="button"
                                  onClick={() => removeAudit(audit.id)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                ) : (
                  <div className="empty-state">
                    {auditsLoading ? "Chargement de l'historique..." : "Aucun controle sauvegarde pour le moment."}
                  </div>
                )}
              </div>
            </section>

            <AdminUsersPanel
              error={usersError}
              loading={usersLoading}
              users={users}
              onCreateUser={createUser}
              onChangePassword={changeUserPassword}
              onRefresh={refreshUsers}
              onToggleUser={toggleUser}
            />
          </div>
        ) : null}
      </main>
    </div>
  );
}
