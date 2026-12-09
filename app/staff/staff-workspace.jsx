"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useRef, useState } from "react";

const sessionStorageKey = "nexa-auth-session";

function ownerSession(intent, token, scope) {
  return fetch("/api/admin/session", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: new URLSearchParams({ intent, ...(scope && { scope }) }),
  });
}

export default function StaffWorkspace({ url, publishableKey, demo }) {
  const client = useMemo(() => url && createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: sessionStorageKey },
  }), [url, publishableKey]);
  const [ownerWorkspaceOpen, setOwnerWorkspaceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [restoringSession, setRestoringSession] = useState(Boolean(client));
  const [error, setError] = useState("");
  const ownerActive = useRef(false);
  const workspaceScope = useRef(null);
  const ownerFrame = useRef(null);
  const recoveringFrame = useRef(false);
  const refreshedOwnerToken = useRef(null);
  const ownerRefresh = useRef(null);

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

  async function openSession(session) {
    const response = await ownerSession("open-session", session.access_token);
    if (!response.ok) {
      setError(response.status === 403 ? "Tài khoản chưa được cấp quyền nhân viên." : "Không kiểm tra được quyền nhân viên. Hãy thử lại.");
      return;
    }
    const { role } = await response.json();
    workspaceScope.current = role === "owner" ? null : "staff";
    ownerActive.current = true;
    refreshedOwnerToken.current = session.access_token;
    setOwnerWorkspaceOpen(true);
  }

  useEffect(() => {
    if (!client) return;
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" && ownerActive.current && session) {
        window.setTimeout(() => { if (active) void renewOwnerSession(); }, 0);
      }
      if (event === "SIGNED_OUT") {
        ownerActive.current = false;
        workspaceScope.current = null;
        refreshedOwnerToken.current = null;
        setOwnerWorkspaceOpen(false);
        void ownerSession("close-workspace").catch(() => {});
      }
    });

    async function restore() {
      try {
        if (new URLSearchParams(window.location.search).has("signedOut")) {
          const { error: failure } = await client.auth.signOut({ scope: "local" });
          if (failure) {
            window.localStorage.removeItem(sessionStorageKey);
            window.location.replace("/admin");
            return;
          }
          window.history.replaceState(null, "", "/admin");
          return;
        }
        const { data } = await client.auth.getSession();
        if (data.session && active) await openSession(data.session);
      } catch {
        if (active) setError("Chưa khôi phục được phiên. Hãy tải lại trang để thử lại.");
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
      document.removeEventListener("visibilitychange", resume);
    };
  }, [client]);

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
      recoveringFrame.current = false;
      return;
    }
    if (recoveringFrame.current) return;
    if (await renewOwnerSession(true) && ownerFrame.current === frame) {
      recoveringFrame.current = true;
      frame.contentWindow.location.replace(frame.src);
    }
  }

  if (ownerWorkspaceOpen) {
    return <iframe ref={ownerFrame} onLoad={recoverOwnerFrame} className="staff-original-workspace" title="Workspace quản trị NEXA"
      src={workspaceScope.current ? "/workspace.html?module=staff" : "/workspace.html?v=nexa-original-workspace"} />;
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
          <fieldset disabled={busy || restoringSession || !client}>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Mật khẩu<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="staff-primary">{restoringSession ? "Đang kiểm tra phiên…" : busy ? "Đang đăng nhập…" : "Đăng nhập"}</button>
          </fieldset>
        </form>
      </main>
  );
}
