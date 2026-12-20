import { Notice } from "./Notice";
import { MAX_PARTICIPANTS } from "@ptl/shared";
import { deriveView } from "./phase";
import { Ritual } from "./Ritual";
import { lazy, Suspense } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { StarCanvas, useSceneStats } from "./StarCanvas";
import type { StarEngine } from "./engine/StarEngine";
import { sound } from "./engine/audio";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router";
import { useState, useEffect, useContext, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Play,
  BookOpen,
  KeyRound,
  X,
  WifiOff,
  Copy,
  Check,
  Share2,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Id, type City } from "@ptl/shared";
import QRCode from "qrcode";
import { Winter } from "./Winter";
import { CityPicker } from "./CityPicker";
import {
  ConfigContext,
  loadConfig,
  request,
  ApiFailure,
  useMetrics,
  preview,
  type Config,
} from "./lib/api";
import { rememberCast, restore, save } from "./lib/session";
import type { Session } from "./lib/session";
import { enter, useCircle } from "./lib/realtime/circle";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/cormorant-garamond/latin-500-italic.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "./styles/styles.css";
function Star() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className="star">
      <defs>
        <linearGradient id="facet" x2=".8" y2="1">
          <stop stopColor="#fffde1" />
          <stop offset=".5" stopColor="#ffe8a4" />
          <stop offset="1" stopColor="#eb932d" />
        </linearGradient>
      </defs>
      <path
        fill="url(#facet)"
        d="M60 4 73 43 115 44 82 69 94 110 60 86 26 110 38 69 5 44 47 43Z"
      />
      <path
        fill="#fffbd0"
        d="M60 4V61L47 43ZM5 44 60 61 38 69ZM26 110 60 61V86ZM94 110 60 61 82 69ZM115 44 60 61 73 43Z"
      />
      <path
        fill="#ef972a"
        d="M60 61V4L73 43ZM60 61 5 44 47 43ZM60 61 26 110 38 69ZM60 61 94 110 60 86ZM60 61 115 44 82 69Z"
        opacity=".54"
      />
      <circle
        cx="60"
        cy="61"
        r="5"
        fill="#fff"
        style={{ filter: "blur(5px)" }}
      />
    </svg>
  );
}
const Layout = import.meta.env.DEV ? lazy(() => import("./dev/Layout")) : null;
const Lab = import.meta.env.DEV
  ? lazy(() => import("./dev/Lab").then((m) => ({ default: m.Lab })))
  : null;
const inLab = !!Lab && ["/lab", "/lab/tree"].includes(location.pathname);
function Home() {
  const anchor = useRef<HTMLButtonElement>(null),
    engine = useRef<StarEngine | null>(null),
    tier = useRef(1);

  return (
    <main className="home">
      <StarCanvas anchor={anchor} controller={engine} />
      <div className="hero">
        <button
          className="beacon"
          ref={anchor}
          aria-label="Make the star sparkle"
          onClick={() => {
            tier.current = (tier.current % 6) + 1;
            engine.current?.setTier(tier.current);
            engine.current?.illuminate();
            sound.play(tier.current === 6 ? "finale" : "touch");
          }}
        >
          <Star />
          {Array.from({ length: 26 }, (_, i) => (
            <i
              key={i}
              style={{
                left: 50 + Math.cos(i * 2.4) * (24 + (i % 8) * 4) + "%",
                top: 49 + Math.sin(i * 2.4) * (36 + (i % 5) * 7) + "%",
                animationDelay: -i * 0.37 + "s",
              }}
            />
          ))}
        </button>
        <h1>
          Pass the <em>Light</em>
        </h1>
        <p>Different places. Same Christmas.</p>
        <div className="actions">
          <Link className="primary" to="/create">
            Start a journey <ArrowRight />
          </Link>
          <Link className="secondary" to="/join">
            <KeyRound /> Join with a code
          </Link>
        </div>
        <Link className="demo" to="/demo">
          <Play size={14} fill="currentColor" /> Experience a demo
        </Link>
      </div>
    </main>
  );
}
function Back() {
  return (
    <Link className="back" to="/">
      <ArrowLeft />
      Home
    </Link>
  );
}
function Details({
  joining = false,
  demo = false,
}: {
  joining?: boolean;
  demo?: boolean;
}) {
  const codeFromUrl = useParams().code?.toUpperCase();
  const [code, setCode] = useState(codeFromUrl ?? ""),
    [name, setName] = useState(""),
    [city, setCity] = useState<City>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const config = useContext(ConfigContext),
    navigate = useNavigate();
  if (
    joining &&
    codeFromUrl &&
    Id.safeParse(codeFromUrl).success &&
    restore(codeFromUrl)
  )
    return <Navigate to={"/c/" + codeFromUrl} replace />;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (joining && !Id.safeParse(code).success)
      return setError("Enter the 8-character code from your invitation.");
    if (joining && restore(code)) return navigate("/c/" + code);
    if (!name.trim() || !city)
      return setError("Enter your name and choose a city from the list.");
    if (!config)
      return setError(
        preview
          ? "Local preview only. AWS is disconnected."
          : "The service is unavailable. Refresh to try again.",
      );
    setBusy(true);
    setError("");
    try {
      const data = { name: name.trim(), city };
      const result = demo
        ? await request(config, "demo", data)
        : joining
          ? { ...(await request(config, "join", data, { code })), code }
          : await request(config, "create", data);
      if ("botTokens" in result && Array.isArray(result.botTokens))
        rememberCast(result.code, result.botTokens);
      const persistent = save(result);
      navigate("/c/" + result.code, { replace: true, state: { persistent } });
    } catch (err) {
      setError(
        err instanceof ApiFailure
          ? err.message
          : "Connection interrupted. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="inside">
      <section className="panel">
        <Back />
        <h1>
          {demo ? "Guided demo" : joining ? "Join a circle" : "Start a journey"}
        </h1>
        <p>
          {demo
            ? "Pass a real star to three simulated friends. You can invite a second device too."
            : joining
              ? "Find the people who invited you."
              : `Create a private circle for up to ${MAX_PARTICIPANTS} people.`}
        </p>
        <form onSubmit={submit}>
          {preview && (
            <small className="previewNote">
              Local preview · Circle connections are off.
            </small>
          )}
          {joining && (
            <label>
              Circle code
              <input
                placeholder="8-character code"
                autoComplete="off"
                value={code}
                onChange={(e) =>
                  setCode(
                    e.target.value
                      .replace(/[\s-]/g, "")
                      .toUpperCase()
                      .slice(0, 8),
                  )
                }
                required
              />
            </label>
          )}
          <label>
            Your name
            <div className="field">
              <UserRound />
              <input
                required
                maxLength={24}
                placeholder="What should we call you?"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          </label>
          <CityPicker city={city} onChange={setCity} />
          {error && <div role="alert">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy
              ? "Connecting…"
              : demo
                ? "Enter the demo"
                : joining
                  ? "Join circle"
                  : "Create circle"}
            <ArrowRight />
          </button>
        </form>
      </section>
    </main>
  );
}
function Lobby({ fixture }: { fixture?: Session } = {}) {
  const params = useParams();
  const code = fixture?.code ?? params.code?.toUpperCase() ?? "";
  const config = useContext(ConfigContext);
  const session = fixture ?? restore(code);
  const { snapshot, connection, error } = useCircle();
  const [starting, setStarting] = useState(false);
  const [qr, setQr] = useState(""),
    [message, setMessage] = useState("");
  const location = useLocation();
  const url = window.location.origin + "/join/" + code;
  useEffect(() => {
    if (fixture || !config || !session) return;
    return enter(config, session);
  }, [code, config, session?.participantId]);
  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(url, { width: 330, margin: 4, color: { dark: "#081930" } })
      .then((src) => {
        if (mounted) setQr(src);
      })
      .catch(() => setMessage("Use the invite link instead."));
    return () => {
      mounted = false;
    };
  }, [url]);
  if (!Id.safeParse(code).success) return <Navigate to="/join" replace />;
  if (!session && connection !== "expired")
    return <Navigate to={"/join/" + code} replace />;
  async function share(copy: boolean) {
    try {
      if (!copy && navigator.share)
        await navigator.share({ title: "Pass the Light", url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage("Invite link copied");
        setTimeout(() => setMessage(""), 3000);
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setMessage(url);
    }
  }

  const data = snapshot?.circle.code === code ? snapshot : null;
  if (
    config &&
    session &&
    data &&
    deriveView(data, session.participantId, Date.now()) !== "lobby"
  )
    return (
      <Ritual
        qr={qr}
        key={code}
        config={config}
        session={session}
        data={data}
      />
    );
  return (
    <main className="inside">
      <section className="panel lobby">
        <Back />
        {!data ? (
          <>
            <h1>
              {connection === "expired" ? "Circle unavailable" : "Your circle"}
            </h1>
            <p role="status">
              {error ??
                (preview
                  ? "Local preview only. AWS is disconnected."
                  : connection === "offline"
                    ? "Waiting for a connection…"
                    : "Connecting…")}
            </p>
            {connection === "expired" && (
              <Link className="primary" to="/join">
                Join a circle
              </Link>
            )}
          </>
        ) : (
          <>
            <h1>{data.circle.name}</h1>
            <p role="status">
              {error ?? (connection === "live" ? "Connected" : "Reconnecting…")}
            </p>
            {location.state?.persistent === false && (
              <small>
                Storage is off. Keep this tab open to stay in the circle.
              </small>
            )}
            <Notice />
            <div className="lobbyGrid">
              <div className="invite">
                {qr && (
                  <img
                    src={qr}
                    width="158"
                    height="158"
                    alt="Scan to join this circle"
                  />
                )}
                <small>Circle code</small>
                <strong>{code}</strong>
                <div>
                  <button className="primary" onClick={() => share(true)}>
                    {message === "Invite link copied" ? <Check /> : <Copy />}
                    Copy link
                  </button>
                  {typeof navigator.share === "function" && (
                    <button
                      className="secondary"
                      aria-label="Share invitation"
                      onClick={() => share(false)}
                    >
                      <Share2 />
                    </button>
                  )}
                </div>
                <small role="status">
                  {message || "Share only with your circle."}
                </small>
              </div>
              <div>
                <h2>
                  <UsersRound /> Your circle{" "}
                  <span>
                    {data.participants.length} / {MAX_PARTICIPANTS}
                  </span>
                </h2>
                <ul
                  data-dense={data.participants.length > 8}
                  aria-live="polite"
                >
                  {data.participants.map((p) => (
                    <li key={p.id}>
                      <b style={{ color: p.color }}>{p.name[0]}</b>
                      <span>
                        {p.name}
                        {p.id === session?.participantId ? " (you)" : ""}
                        <small>
                          {p.city.name}
                          {p.city.approximate && p.city.nearest
                            ? " · near " + p.city.nearest
                            : ""}
                          , {p.city.country}
                        </small>
                      </span>
                      {p.isHost && <small>Host</small>}
                    </li>
                  ))}
                </ul>
                {data.participants.find((p) => p.id === session?.participantId)
                  ?.isHost ? (
                  <button
                    className="primary begin"
                    disabled={
                      starting ||
                      data.participants.length < 2 ||
                      connection === "offline"
                    }
                    onClick={async () => {
                      if (!session || !config || starting) return;
                      setStarting(true);
                      try {
                        const { startedAt } = await request(
                          config,
                          "begin",
                          {},
                          { session },
                        );
                        useCircle
                          .getState()
                          .confirm?.({
                            circle: code,
                            type: "circle.begun",
                            data: { startedAt },
                            at: startedAt,
                          });
                      } catch {
                        setMessage("Could not begin. Please try again.");
                        await useCircle.getState().refresh?.();
                      } finally {
                        setStarting(false);
                      }
                    }}
                  >
                    {starting ? "Starting…" : "Begin the journey"}
                    <ArrowRight />
                  </button>
                ) : (
                  <p>
                    Waiting for {data.participants.find((p) => p.isHost)?.name}{" "}
                    to begin
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
function Diagnostics({ close }: { close: () => void }) {
  const scene = useSceneStats();
  const config = useContext(ConfigContext),
    { snapshot: s, mode, connection } = useCircle(),
    { times, log } = useMetrics();
  return (
    <aside>
      <button aria-label="Close AWS panel" onClick={close}>
        <X />
      </button>
      <strong>AWS · {config?.region ?? "Disconnected"}</strong>
      <p>
        {s ? connection : "No active circle"} · {mode ?? "—"}
      </p>
      <p>
        Owner{" "}
        {s?.participants.find((p) => p.id === s.star.ownerId)?.name ?? "—"} · v
        {s?.star.version ?? "—"}
      </p>
      {scene.fps > 0 && (
        <p>
          {scene.fps} fps · Quality {scene.quality} · DPR {scene.dpr}
          <br />
          {scene.changes.join(" · ")}
        </p>
      )}
      <p>API round trips (ms) {times.join(", ") || "—"}</p>
      <h2>AppSync events · {log.length}/20</h2>
      {log.map((item, i) => (
        <p key={i}>
          {item.type} {item.version ? "v" + item.version : ""} · {item.latency}{" "}
          ms
        </p>
      ))}
    </aside>
  );
}
function App() {
  useEffect(()=>{
    const root=document.documentElement;
    function measure(){
      const zoom=parseFloat(getComputedStyle(root).zoom)||1;
      root.style.setProperty("--page-scale",String(zoom));
      root.toggleAttribute("data-compact",innerHeight/zoom<670&&innerWidth/zoom>900);
    }
    const observer=new ResizeObserver(measure);
    observer.observe(root);measure();
    return ()=>observer.disconnect()
  },[]);

  const [muted, setMuted] = useState(sound.muted);
  useEffect(() => {
    window.addEventListener("pointerdown", sound.unlock, true);
    window.addEventListener("keydown", sound.unlock, true);
    return () => {
      window.removeEventListener("pointerdown", sound.unlock, true);
      window.removeEventListener("keydown", sound.unlock, true);
    };
  }, []);

  const [config, setConfig] = useState<Config | null>(null),
    [loaded, setLoaded] = useState(preview || inLab);
  const [online, setOnline] = useState(navigator.onLine);
  const [aws, setAws] = useState(
    new URLSearchParams(location.search).get("aws") === "1",
  );
  const dialog = useRef<HTMLDialogElement>(null),
    hold = useRef<number>(0),
    held = useRef(false);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    if (!preview && !inLab)
      loadConfig()
        .then(async (c) => {
          if (c) {
            const { Amplify } = await import("aws-amplify");
            Amplify.configure({
              API: {
                Events: {
                  endpoint: c.eventsHttpUrl,
                  region: c.region,
                  apiKey: c.eventsApiKey,
                  defaultAuthMode: "apiKey",
                },
              },
            });
            setConfig(c);
          }
        })
        .catch(() => setConfig(null))
        .finally(() => setLoaded(true));
    return () => {
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", sync);
    };
  }, []);
  return (
    <ConfigContext.Provider value={config}>
      <Winter />
      <header>
        <Link
          to="/"
          className="brand"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={() => {
            held.current = false;
            hold.current = window.setTimeout(() => {
              held.current = true;
              setAws((v) => !v);
            }, 700);
          }}
          onPointerUp={() => clearTimeout(hold.current)}
          onPointerLeave={() => clearTimeout(hold.current)}
          onPointerCancel={() => clearTimeout(hold.current)}
          onClick={(e) => {
            if (held.current) e.preventDefault();
          }}
        >
          <svg aria-hidden viewBox="0 0 40 40">
            <path
              d="m20 0 3 14 10-7-7 10 14 3-14 3 7 10-10-7-3 14-3-14-10 7 7-10-14-3 14-3L7 7l10 7Z"
              fill="currentColor"
            />
          </svg>
          Pass the Light
        </Link>
        <div className="utilities">
          <button
            className="audioToggle"
            aria-label={muted ? "Enable sound" : "Mute sound"}
            onClick={() => {
              sound.mute(!muted);
              setMuted(!muted);
              if (muted) sound.play("memory");
            }}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
          <button className="help" onClick={() => dialog.current?.showModal()}>
            <BookOpen /> How it works
          </button>
        </div>
      </header>
      {!online && (
        <div className="banner" role="status">
          <WifiOff /> Offline · Waiting for a connection
        </div>
      )}
      {online && loaded && !config && !preview && (
        <div role="alert" className="banner">
          Unable to connect.{" "}
          <button onClick={() => location.reload()}>Retry</button>
        </div>
      )}
      {loaded ? (
        <Routes>
          {Lab && (
            <Route
              path="/lab"
              element={
                <Suspense fallback={null}>
                  <Lab />
                </Suspense>
              }
            />
          )}
          {Lab && (
            <Route
              path="/lab/tree"
              element={
                <Suspense fallback={null}>
                  <Lab tree />
                </Suspense>
              }
            />
          )}
          {Layout && (
            <Route
              path="/lab/layout"
              element={
                <Suspense fallback={null}>
                  <Layout Lobby={Lobby} />
                </Suspense>
              }
            />
          )}
          <Route path="/" element={<Home />} />
          <Route path="/create" element={<Details key="create" />} />
          <Route path="/join/:code?" element={<Details key="join" joining />} />
          <Route path="/c/:code" element={<Lobby />} />
          <Route path="/demo" element={<Details key="demo" demo />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <main className="inside" role="status">
          Gathering the stars…
        </main>
      )}
      <dialog ref={dialog} className="panel" aria-labelledby="help-title">
        <button
          className="close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h1 id="help-title">How it works</h1>
        <ol>
          <li>
            <strong>Gather your circle</strong>Invite up to{" "}
            {MAX_PARTICIPANTS - 1} friends or family members with a link or
            code.
          </li>
          <li>
            <strong>Pass the star</strong>Add a voice wish if you like, then
            flick the star to someone else. Each person gets an ornament.
          </li>
          <li>
            <strong>Light the tree</strong>Once everyone has held the star, your
            host can start the countdown.
          </li>
        </ol>
        <button className="primary" onClick={() => dialog.current?.close()}>
          Got it
        </button>
      </dialog>
      {aws && <Diagnostics close={() => setAws(false)} />}
    </ConfigContext.Provider>
  );
}
import "./styles/stage.css";
import "./styles/layout.css";
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
