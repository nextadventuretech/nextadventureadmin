"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";
import routes from "../../public/manage-routes";

const sessionStorageKey = "nexa-auth-session";

function setEntryPath(path) {
  if (window.location.pathname + window.location.search !== path) {
    window.history.replaceState(null, "", path);
  }
}

function enterWorkspace() {
  if (window.location.pathname === "/login") {
    setEntryPath(routes.destination(new URLSearchParams(window.location.search).get("next")));
  }
}

function showWorkspaceIdentity(frame, identity) {
  const badge = frame?.contentDocument?.getElementById("workspace-identity");
  if (!badge || !identity) return;
  badge.querySelector("[data-workspace-role]").textContent = identity.role === "owner" ? "Admin" : "Nhân viên";
  badge.querySelector("[data-workspace-email]").textContent = identity.email;
  badge.hidden = false;
}

function ownerSession(intent, token, scope) {
  return fetch("/api/admin/session", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: new URLSearchParams({ intent, ...(scope && { scope }) }),
  });
}

export default function StaffWorkspace({ url, publishableKey, demo, initialWorkspace, initialSessionDigest }) {
  const client = useMemo(() => url && createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: sessionStorageKey },
  }), [url, publishableKey]);
  const [workspaceMode, setWorkspaceMode] = useState(initialWorkspace);
  const [frameReady, setFrameReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [restoringSession, setRestoringSession] = useState(Boolean(client));
  const [error, setError] = useState("");
  const ownerActive = useRef(false);
  const workspaceScope = useRef(initialWorkspace === "staff" ? "staff" : null);
  const ownerFrame = useRef(null);
  const workspaceIdentity = useRef(null);
  const recoveringFrame = useRef(false);
  const retriedFrame = useRef(false);
  const refreshedOwnerToken = useRef(null);
  const ownerRefresh = useRef(null);
  const sessionGeneration = useRef(0);

  async function login(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const { data, error: failure } = await client.auth.signInWithPassword({
        email: fields.get("email").trim(),
        password: fields.get("password"),
      });
      if (failure) {
        setError("Đăng nhập thất bại. Kiểm tra email và mật khẩu rồi thử lại.");
        return;
      }
      form.reset();
      await openSession(data.session);
    } catch {
      setError("Không tải được dữ liệu. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }

  function leaveWorkspace(message = "") {
    sessionGeneration.current += 1;
    ownerActive.current = false;
    workspaceScope.current = null;
    refreshedOwnerToken.current = null;
    workspaceIdentity.current = null;
    retriedFrame.current = false;
    setFrameReady(false);
    setWorkspaceMode(null);
    setError(message);
    setEntryPath("/login");
    void ownerSession("close-workspace").catch(() => {});
  }

  async function openSession(session, recoverFrame = true) {
    const generation = ++sessionGeneration.current;
    const response = await ownerSession("open-session", session.access_token);
    if (generation !== sessionGeneration.current) return false;
    if (!response.ok) {
      leaveWorkspace(response.status === 403 ? "Tài khoản chưa được cấp quyền nhân viên." : "Không kiểm tra được quyền nhân viên. Hãy thử lại.");
      return false;
    }
    const { role } = await response.json();
    if (generation !== sessionGeneration.current) return false;
    workspaceScope.current = role === "owner" ? null : "staff";
    workspaceIdentity.current = { role, email: session.user.email ?? "" };
    showWorkspaceIdentity(ownerFrame.current, workspaceIdentity.current);
    ownerActive.current = true;
    refreshedOwnerToken.current = session.access_token;
    setWorkspaceMode(role === "owner" ? "owner" : "staff");
    enterWorkspace();
    const frame = ownerFrame.current?.contentDocument;
    if (recoverFrame && frame?.readyState === "complete" && frame.location?.pathname === "/workspace.html") {
      void recoverOwnerFrame();
    }
    return true;
  }

  useEffect(() => {
    if (!client) return;
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && ownerActive.current && session) {
        window.setTimeout(() => { if (active) void renewOwnerSession(); }, 0);
      }
      if (event === "SIGNED_OUT") {
        leaveWorkspace();
      }
    });

    async function restore() {
      try {
        if (new URLSearchParams(window.location.search).has("signedOut")) {
          const { error: failure } = await client.auth.signOut({ scope: "local" });
          if (failure) {
            window.localStorage.removeItem(sessionStorageKey);
            window.location.replace("/login");
            return;
          }
          setEntryPath("/login");
          return;
        }
        const { data } = await client.auth.getSession();
        if (!active) return;
        if (data.session) {
          const token = data.session.access_token;
          const digest = initialSessionDigest && globalThis.crypto?.subtle
            ? await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)) : null;
          if (!active) return;
          if (digest && Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("") === initialSessionDigest) {
            ownerActive.current = true;
            refreshedOwnerToken.current = token;
            workspaceIdentity.current = { role: initialWorkspace, email: data.session.user.email ?? "" };
            showWorkspaceIdentity(ownerFrame.current, workspaceIdentity.current);
            enterWorkspace();
            const frame = ownerFrame.current?.contentDocument;
            if (frame?.readyState === "complete" && frame.location?.pathname === "/workspace.html") {
              void recoverOwnerFrame();
            }
          } else await openSession(data.session);
        }
        else if (initialWorkspace) {
          leaveWorkspace();
        }
      } catch {
        if (active) leaveWorkspace("Chưa khôi phục được phiên. Vui lòng đăng nhập lại.");
      } finally {
        if (active) setRestoringSession(false);
      }
    }
    void restore();
    const resume = () => {
      if (document.visibilityState === "visible") void renewOwnerSession();
    };
    const renewFromFrame = async (event) => {
      if (event.origin !== window.location.origin || event.source !== ownerFrame.current?.contentWindow
        || event.data?.type !== "nexa:renew-owner-session" || !event.ports[0]) return;
      event.ports[0].postMessage(await renewOwnerSession(true));
      event.ports[0].close();
    };
    const timer = window.setInterval(resume, 30_000);
    const restorePage = () => ownerFrame.current?.contentWindow?.postMessage(
      { type: "nexa:restore-page" }, window.location.origin,
    );
    window.addEventListener("popstate", restorePage);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    window.addEventListener("message", renewFromFrame);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("message", renewFromFrame);
      window.removeEventListener("popstate", restorePage);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [client, initialWorkspace, initialSessionDigest]);

  async function renewOwnerSession(force = false) {
    if (!ownerActive.current) return false;
    if (ownerRefresh.current) return ownerRefresh.current;
    ownerRefresh.current = (async () => {
      try {
        const { data } = await client.auth.getSession();
        const token = data.session?.access_token;
        if (!token || !ownerActive.current) return false;
        if (!force && refreshedOwnerToken.current === token) return true;
        const response = await ownerSession("workspace", token, workspaceScope.current);
        if (!response.ok) {
          refreshedOwnerToken.current = null;
          return false;
        }
        if (ownerActive.current) {
          refreshedOwnerToken.current = token;
          return true;
        }
        await ownerSession("close-workspace");
        return false;
      } catch {
        refreshedOwnerToken.current = null;
        return false;
      }
    })();
    try {
      return await ownerRefresh.current;
    } finally {
      ownerRefresh.current = null;
    }
  }

  async function recoverOwnerFrame() {
    const frame = ownerFrame.current;
    if (!frame) return;
    if (frame.contentDocument?.getElementById("main")) {
      showWorkspaceIdentity(frame, workspaceIdentity.current);
      retriedFrame.current = false;
      setFrameReady(true);
      return;
    }
    setFrameReady(false);
    if (recoveringFrame.current || !ownerActive.current) return;
    if (retriedFrame.current) {
      leaveWorkspace("Chưa mở được Nexa. Vui lòng đăng nhập lại.");
      return;
    }
    recoveringFrame.current = true;
    try {
      let recovered = await renewOwnerSession(true);
      if (!recovered) {
        const { data } = await client.auth.getSession();
        if (!data.session) {
          leaveWorkspace();
          return;
        }
        recovered = await openSession(data.session, false);
      }
      if (recovered && ownerFrame.current === frame && ownerActive.current) {
        retriedFrame.current = true;
        frame.contentWindow.location.replace(frame.src);
      }
    } catch {
      leaveWorkspace("Chưa khôi phục được phiên. Vui lòng đăng nhập lại.");
    } finally {
      recoveringFrame.current = false;
    }
  }

  if (workspaceMode) {
    return <>
      {!frameReady && <div className="staff-workspace-loading" role="status">Đang mở Nexa…</div>}
      <iframe ref={ownerFrame} onLoad={recoverOwnerFrame} className="staff-original-workspace" title="Workspace quản trị NEXA"
        style={frameReady ? undefined : { visibility: "hidden" }}
        src={workspaceMode === "staff" ? "/workspace.html?module=staff&v=nexa-contract-travel-dates-2" : "/workspace.html?v=nexa-contract-travel-dates-2"} />
    </>;
  }

  if (restoringSession) {
    return (
      <main className="staff staff-login-page" aria-busy="true">
        <header className="staff-header">
          <div><span className="staff-brand">NEXA</span><p role="status">Đang mở Nexa…</p></div>
        </header>
      </main>
    );
  }

  return (
      <main className="staff staff-login-page">
        <header className="staff-header">
          <div><span className="staff-brand">NEXA</span><h1>Đăng nhập Nexa</h1></div>
        </header>
        {demo && <p className="staff-identity">Bản thử local. Chỉ nhập dữ liệu giả.</p>}
        {error && <p className="staff-error" role="alert">{error}</p>}
        <form className="staff-card staff-login" onSubmit={login}>
          {!client && <p>Trang nhân viên đang chờ cấu hình Supabase.</p>}
          <fieldset disabled={busy || !client}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="staff-primary">{busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
          </fieldset>
        </form>
      </main>
  );
}
