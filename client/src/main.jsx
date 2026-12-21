import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  Layers,
  LayoutDashboard,
  Monitor,
  Users,
  ArrowLeftRight,
  Wrench,
  LogOut,
  Menu,
  RefreshCw,
  X,
  ShieldCheck,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./index.css";
import { api } from "./api";
import { lazy, Suspense } from "react";
const Dashboard = lazy(() =>
  import("./dashboard").then((m) => ({ default: m.Dashboard })),
);
import { Form } from "./forms";
import { Listing, Details, pages, State } from "./records";
function Logo() {
  return (
    <div className="logo">
      <Layers />
      AssetTrack
    </div>
  );
}
function Login({ success }) {
  const [busy, set] = useState(false),
    [error, report] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    set(true);
    try {
      await api.post("/auth/login", {
        password: e.currentTarget.password.value,
      });
      success();
    } catch (err) {
      report(err.message);
      set(false);
    }
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <Logo />
        <h1>Administrator sign in</h1>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
function DetailRoute(props) {
  return <Details {...props} id={useParams().id} />;
}
function Workspace() {
  const [mobile, toggle] = useState(false),
    [spec, open] = useState(null),
    [toast, notify] = useState(""),
    [revision, bump] = useState(0);
  const navigate = useNavigate(),
    location = useLocation();
  const retry = () => bump((i) => i + 1);
  const props = { open, revision, retry };
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  async function logout() {
    try {
      await api.post("/auth/logout", {});
      window.dispatchEvent(new Event("expired"));
    } catch (err) {
      notify(err.message);
    }
  }
  const icons = [LayoutDashboard, Monitor, Users, ArrowLeftRight, Wrench];
  return (
    <div
      className="shell"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      {mobile && (
        <button
          className="shade"
          aria-label="Dismiss menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={mobile ? "visibleMenu" : ""}>
        <Logo />
        <button
          aria-label="Close menu"
          className="mobile"
          onClick={() => toggle(false)}
        >
          <X />
        </button>
        <small>WORKSPACE</small>
        <nav>
          {Object.entries(pages).map(([key, title], i) => {
            const Icon = icons[i];
            return (
              <NavLink
                key={key}
                to={key === "dashboard" ? "/" : "/" + key}
                onClick={() => toggle(false)}
              >
                <Icon />
                {title}
              </NavLink>
            );
          })}
        </nav>
        <button className="logout" onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle(true)}
          >
            <Menu />
          </button>
          <span>
            Workspace /{" "}
            <b>
              {pages[location.pathname.split("/")[1] || "dashboard"] || "Page"}
            </b>
          </span>
          <button aria-label="Refresh" title="Refresh" onClick={retry}>
            <RefreshCw />
          </button>
          <div>
            <ShieldCheck />
            Administrator
          </div>
        </header>
        <article>
          <Routes>
            <Route
              path="/"
              element={
                <Suspense fallback={<State />}>
                  <Dashboard {...props} />
                </Suspense>
              }
            />
            {Object.keys(pages)
              .slice(1)
              .flatMap((k) => [
                <Route
                  key={k}
                  path={"/" + k}
                  element={<Listing {...props} resource={k} />}
                />,
                <Route
                  key={k + "detail"}
                  path={"/" + k + "/:id"}
                  element={<DetailRoute {...props} resource={k} />}
                />,
              ])}
            <Route
              path="*"
              element={<Link to="/">Page not found. Return to overview</Link>}
            />
          </Routes>
        </article>
      </main>
      {spec && (
        <Form
          spec={spec}
          close={() => open(null)}
          done={(deleted) => {
            if (deleted) navigate("/" + spec.resource);
            open(null);
            retry();
            notify(deleted ? "Record deleted" : "Changes saved");
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
function App() {
  const [auth, set] = useState(null);
  useEffect(() => {
    const expire = () => set(false);
    window.addEventListener("expired", expire);
    api.get("/auth/me").then(
      () => set(true),
      (err) => set(err.code === "UNAUTHORIZED" ? false : err),
    );
    return () => window.removeEventListener("expired", expire);
  }, []);
  if (auth === true) return <Workspace />;
  if (auth === false) return <Login success={() => set(true)} />;
  return <State error={auth} retry={() => window.location.reload()} />;
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
