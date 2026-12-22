import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { resolvePublicOrigin, safeNextPath } from "@/lib/auth-redirect";

/**
 * PKCE: 코드 검증기는 브라우저가 보낸 *요청* Cookie에만 있음.
 * NextResponse.next()만 getAll() 하면 빈 배열 → exchangeCodeForSession 항상 실패.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = safeNextPath(requestUrl.searchParams.get("next"));
  const origin = resolvePublicOrigin({
    requestUrl,
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    nodeEnv: process.env.NODE_ENV,
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
  });

  const authResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            authResponse.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const redirectUrl = new URL(nextPath, origin);
      const redirectResponse = NextResponse.redirect(redirectUrl);
      authResponse.cookies.getAll().forEach((cookie) => {
        redirectResponse.cookies.set(cookie);
      });
      return redirectResponse;
    }

    const failUrl = new URL("/login", origin);
    failUrl.searchParams.set("error", "auth_failed");
    failUrl.searchParams.set("reason", "exchange_failed");
    const failResponse = NextResponse.redirect(failUrl);
    authResponse.cookies.getAll().forEach((cookie) => {
      failResponse.cookies.set(cookie);
    });
    return failResponse;
  }

  const errorUrl = new URL("/login", origin);
  errorUrl.searchParams.set("error", "auth_failed");
  errorUrl.searchParams.set("reason", "missing_code");
  const errorResponse = NextResponse.redirect(errorUrl);
  authResponse.cookies.getAll().forEach((cookie) => {
    errorResponse.cookies.set(cookie);
  });
  return errorResponse;
}
