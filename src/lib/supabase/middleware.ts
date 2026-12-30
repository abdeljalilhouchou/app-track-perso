import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { INVITE_COOKIE, invitePath, isToken } from "@/lib/friends";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getClaims checks the session token's signature locally (no Auth server round trip
  // with asymmetric signing keys) and refreshes an expired session like getUser did.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims ?? null;

  const isAuthRoute =
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/signup") ||
    request.nextUrl.pathname.startsWith("/forgot-password") ||
    request.nextUrl.pathname.startsWith("/auth");

  // A friend's invitation opened before signing in: remembered for a day, then opened by the home
  // page, since signing in, signing up and the code screen all end there.
  const invited = request.nextUrl.pathname.startsWith(invitePath("")) ? request.nextUrl.pathname.split("/")[3] : null;
  const rememberInvite = (response: NextResponse) => {
    if (isToken(invited)) response.cookies.set(INVITE_COOKIE, invited, { path: "/", maxAge: 86400, sameSite: "lax", secure: request.nextUrl.protocol === "https:" });
    return response;
  };

  // Left out of isAuthRoute on purpose: the recovery link signs the user in via /auth/callback
  // before landing here, so redirecting signed-in visitors away (like other auth routes) would
  // bounce them to /dashboard before they can set a new password.
  const isResetPasswordRoute = request.nextUrl.pathname.startsWith("/reset-password");

  const isPublicRoute = request.nextUrl.pathname === "/";

  // Two-factor authentication: a session signed in with the password only (aal1) of an account
  // with a verified factor sees nothing but the code screen. Read from the session cookie, no
  // network call. The database enforces the same rule (migration 0036).
  const isVerificationRoute = request.nextUrl.pathname.startsWith("/verification");
  if (user) {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const needsCode = aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
    if (needsCode && !isVerificationRoute && !isPublicRoute) {
      const url = request.nextUrl.clone();
      url.pathname = "/verification";
      url.search = "";
      return rememberInvite(redirectKeepingSession(url, supabaseResponse));
    }
    if (!needsCode && isVerificationRoute) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      url.search = "";
      return redirectKeepingSession(url, supabaseResponse);
    }
  } else if (isVerificationRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return redirectKeepingSession(url, supabaseResponse);
  }

  if (!user && !isAuthRoute && !isPublicRoute && !isResetPasswordRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return rememberInvite(redirectKeepingSession(url, supabaseResponse));
  }
  // The invitation is on screen: the home page has nothing left to open.
  if (user && invited && request.cookies.has(INVITE_COOKIE)) supabaseResponse.cookies.delete(INVITE_COOKIE);

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return redirectKeepingSession(url, supabaseResponse);
  }

  return supabaseResponse;
}

/**
 * A redirect that keeps the cookies getClaims just wrote. Refreshing a session replaces its
 * refresh token: a redirect without the new cookies leaves the phone with the old, already
 * used token, the next refresh is refused and the person lands back on the sign-in screen
 * (the loop seen in the iPhone app, which often reopens on an expired session).
 */
function redirectKeepingSession(url: URL, from: NextResponse) {
  const response = NextResponse.redirect(url);
  for (const cookie of from.cookies.getAll()) response.cookies.set(cookie);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
