package com.hoppic.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var lastManifestCheckMs: Long = 0L

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
            fileUploadCallback?.onReceiveValue(uris)
            fileUploadCallback = null
        }

    private val mediaPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
            val req = pendingWebPermission
            pendingWebPermission = null
            if (req != null) {
                val allGranted = grants.values.all { it }
                if (allGranted) {
                    req.grant(req.resources)
                } else {
                    req.deny()
                }
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("#202124")
        window.navigationBarColor = Color.parseColor("#202124")

        swipeRefresh = SwipeRefreshLayout(this).apply {
            setColorSchemeColors(Color.parseColor("#E8EAED"))
            setProgressBackgroundColorSchemeColor(Color.parseColor("#303134"))
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#202124"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                userAgentString = "$userAgentString HopPicAndroid/${BuildConfig.VERSION_NAME}"
            }

            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return false
                    val host = uri.host ?: ""
                    // Keep Google OAuth compliant with Google policy via Chrome Custom Tabs
                    if (host.endsWith("accounts.google.com") || host.endsWith("googleusercontent.com")) {
                        CustomTabsIntent.Builder()
                            .setShowTitle(true)
                            .build()
                            .launchUrl(this@MainActivity, uri)
                        return true
                    }
                    val baseHost = Uri.parse(BuildConfig.HOPPIC_BASE_URL).host ?: ""
                    if (baseHost.isNotEmpty() && host != baseHost && !uri.toString().startsWith("blob:")) {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        return true
                    }
                    return false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    swipeRefresh.isRefreshing = false
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = filePathCallback
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        type = "*/*"
                        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("video/mp4", "video/webm", "image/jpeg", "image/png", "image/gif"))
                    }
                    return try {
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileUploadCallback = null
                        false
                    }
                }

                override fun onPermissionRequest(request: PermissionRequest?) {
                    if (request == null) return
                    val needed = mutableListOf<String>()
                    if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                        needed.add(Manifest.permission.CAMERA)
                    }
                    if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                        needed.add(Manifest.permission.RECORD_AUDIO)
                    }
                    if (needed.isEmpty()) {
                        runOnUiThread { request.grant(request.resources) }
                    } else {
                        pendingWebPermission = request
                        mediaPermissionLauncher.launch(needed.toTypedArray())
                    }
                }
            }
        }

        swipeRefresh.addView(webView)
        swipeRefresh.setOnRefreshListener {
            checkForWebOtaSync(force = true)
            webView.reload()
        }
        setContentView(swipeRefresh)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })

        val initialUrl = intent?.dataString?.takeIf { it.startsWith("http") } ?: BuildConfig.HOPPIC_BASE_URL
        webView.loadUrl(initialUrl)
        checkForWebOtaSync(force = true)
    }

    override fun onResume() {
        super.onResume()
        checkForWebOtaSync(force = false)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val url = intent.dataString
        if (!url.isNullOrBlank() && url.startsWith("http")) {
            webView.loadUrl(url)
        }
    }

    /**
     * Automatically detects when HopPic web releases a new build and clears/reloads WebView assets
     * so users never stay stuck on stale cached bundles.
     */
    private fun checkForWebOtaSync(force: Boolean) {
        val now = System.currentTimeMillis()
        if (!force && now - lastManifestCheckMs < 180_000L) return
        lastManifestCheckMs = now

        Thread {
            try {
                val manifestUrl = URL("${BuildConfig.HOPPIC_BASE_URL.trimEnd('/')}/api/apps/manifest")
                val conn = (manifestUrl.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5000
                    readTimeout = 5000
                    setRequestProperty("Accept", "application/json")
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().use { it.readText() }
                    val json = JSONObject(body)
                    val latestVersion = json.optString("version", "")
                    if (latestVersion.isNotBlank()) {
                        val prefs = getSharedPreferences("hoppic_ota", MODE_PRIVATE)
                        val saved = prefs.getString("last_web_version", null)
                        if (saved != null && saved != latestVersion) {
                            prefs.edit().putString("last_web_version", latestVersion).apply()
                            runOnUiThread {
                                webView.clearCache(true)
                                webView.reload()
                            }
                        } else if (saved == null) {
                            prefs.edit().putString("last_web_version", latestVersion).apply()
                        }
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
                // Keep playing cached/live web session offline gracefully
            }
        }.start()
    }
}

