package br.com.klieen.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.BridgeActivity;

/**
 * - window.KlieenNative.openUrl(url): Chrome Custom Tabs (Google OAuth).
 * - klieen://auth/callback?code=…: volta do OAuth → carrega /auth/callback no WebView
 *   (sessão fica no app, não no Chrome).
 */
public class MainActivity extends BridgeActivity {
  private static final String JS_INTERFACE = "KlieenNative";
  /** Mesmo grupo do @capacitor/preferences (PreferencesConfiguration.DEFAULTS). */
  private static final String CAPACITOR_PREFS = "CapacitorStorage";
  private static final String ENV_URL_KEY = "klieen_env_url";
  private static final String PENDING_FCM_TOKEN_KEY = "klieen_pending_fcm_token";

  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    CookieManager.getInstance().setAcceptCookie(true);
    attachKlieenNativeBridge();
    handleAuthDeepLink(getIntent());
  }

  @Override
  public void onStart() {
    super.onStart();
    attachKlieenNativeBridge();
    configureWebViewCookies();
  }

  @Override
  public void onPause() {
    persistWebViewCookies();
    super.onPause();
  }

  @Override
  public void onStop() {
    persistWebViewCookies();
    super.onStop();
  }

  private void configureWebViewCookies() {
    CookieManager cookieManager = CookieManager.getInstance();
    cookieManager.setAcceptCookie(true);
    if (bridge == null) return;
    WebView webView = bridge.getWebView();
    if (webView == null) return;
    cookieManager.setAcceptThirdPartyCookies(webView, true);
  }

  private void persistWebViewCookies() {
    try {
      CookieManager.getInstance().flush();
    } catch (Exception ignored) {
      /* ignore */
    }
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    handleAuthDeepLink(intent);
  }

  private void attachKlieenNativeBridge() {
    if (bridge == null) return;
    WebView webView = bridge.getWebView();
    if (webView == null) return;
    webView.addJavascriptInterface(new KlieenNativeBridge(), JS_INTERFACE);
  }

  /**
   * klieen://auth/callback?code=…&next=… → https://&lt;host-atual&gt;/auth/callback?…
   * Assim o exchange PKCE roda no WebView (cookies do POST /api/auth/google).
   */
  private void handleAuthDeepLink(Intent intent) {
    if (intent == null || bridge == null) return;
    Uri data = intent.getData();
    if (data == null) return;
    if (!"klieen".equalsIgnoreCase(data.getScheme()) && !"klieen-dev".equalsIgnoreCase(data.getScheme())) return;
    if (!"auth".equalsIgnoreCase(data.getHost())) return;

    String path = data.getPath();
    if (path == null || path.isEmpty()) path = "/callback";
    if (!path.startsWith("/")) path = "/" + path;

    String query = data.getEncodedQuery();
    String relative = "/auth" + path + (query != null && !query.isEmpty() ? "?" + query : "");

    runOnUiThread(
      () -> {
        WebView webView = bridge.getWebView();
        if (webView == null) return;
        String origin = resolveRemoteOrigin(webView);
        if (origin == null) return;
        webView.loadUrl(origin + relative);
      }
    );
  }

  /** Origin remoto (dev/prod/local LAN) — evita falha quando WebView ainda está no bootstrap. */
  private String resolveRemoteOrigin(WebView webView) {
    String current = webView.getUrl();
    if (current != null && !current.isEmpty()) {
      try {
        Uri base = Uri.parse(current);
        String host = base.getHost();
        if (host != null && !isBootstrapHost(host)) {
          return base.getScheme() + "://" + base.getAuthority();
        }
      } catch (Exception ignored) {
        /* fallthrough */
      }
    }

    String saved = readSavedEnvUrl(this);
    if (saved == null) return null;
    try {
      Uri savedUri = Uri.parse(saved);
      if (savedUri.getHost() == null) return null;
      return savedUri.getScheme() + "://" + savedUri.getAuthority();
    } catch (Exception ignored) {
      return null;
    }
  }

  private static boolean isBootstrapHost(String host) {
    return "localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host);
  }

  private static String readSavedEnvUrl(Context context) {
    SharedPreferences prefs = context.getSharedPreferences(CAPACITOR_PREFS, Context.MODE_PRIVATE);
    String saved = prefs.getString(ENV_URL_KEY, null);
    if (saved == null || saved.isEmpty()) return null;
    if (!saved.startsWith("http://") && !saved.startsWith("https://")) return null;
    return saved;
  }

  private class KlieenNativeBridge {
    @JavascriptInterface
    public void openUrl(String url) {
      if (url == null || url.isEmpty()) return;
      runOnUiThread(
        () -> {
          try {
            CustomTabsIntent tabs = new CustomTabsIntent.Builder().build();
            tabs.launchUrl(MainActivity.this, Uri.parse(url));
          } catch (Exception e) {
            try {
              Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
              view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
              startActivity(view);
            } catch (Exception ignored) {
              /* ignore */
            }
          }
        }
      );
    }

    /**
     * Lê token FCM gravado pelo bootstrap (Capacitor Preferences),
     * sem depender do bridge Capacitor no WebView remoto.
     */
    @JavascriptInterface
    public String getPendingFcmToken() {
      try {
        SharedPreferences prefs =
            getApplicationContext().getSharedPreferences(CAPACITOR_PREFS, Context.MODE_PRIVATE);
        String token = prefs.getString(PENDING_FCM_TOKEN_KEY, null);
        if (token == null || token.trim().isEmpty()) return "";
        return token.trim();
      } catch (Exception ignored) {
        return "";
      }
    }

    @JavascriptInterface
    public void clearPendingFcmToken() {
      try {
        SharedPreferences prefs =
            getApplicationContext().getSharedPreferences(CAPACITOR_PREFS, Context.MODE_PRIVATE);
        prefs.edit().remove(PENDING_FCM_TOKEN_KEY).apply();
      } catch (Exception ignored) {
        /* ignore */
      }
    }
  }
}
