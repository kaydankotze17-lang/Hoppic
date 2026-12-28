package com.hoppic.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var offlineView: LinearLayout
    private var fullscreenView: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var lastManifestCheckMs: Long = 0L

    private val bgDark = Color.parseColor("#071426")
    private val accentCyan = Color.parseColor("#00CFFF")
    private val surfaceBlue = Color.parseColor("#0D223E")

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val data = result.data
            val multiUris = mutableListOf<Uri>()
            val clipData = data?.clipData
            if (result.resultCode == RESULT_OK && clipData != null) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i)?.uri?.let { multiUris.add(it) }
                }
            }
            val uris = if (multiUris.isNotEmpty()) {
                multiUris.toTypedArray()
            } else {
                WebChromeClient.FileChooserParams.parseResult(result.resultCode, data)
            }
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

        window.statusBarColor = bgDark
        window.navigationBarColor = bgDark
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(bgDark)
        }

        swipeRefresh = SwipeRefreshLayout(this).apply {
            setColorSchemeColors(accentCyan, Color.parseColor("#1677FF"))
            setProgressBackgroundColorSchemeColor(surfaceBlue)
        }

        webView = WebView(this).apply {
            setBackgroundColor(bgDark)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            settings.apply {
                javaScriptEnabled = true
                javaScriptCanOpenWindowsAutomatically = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                allowContentAccess = true
                loadWithOverviewMode = true
                useWideViewPort = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                cacheMode = WebSettings.LOAD_DEFAULT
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
                    // Never hijack subframe/iframe requests (YouTube, Coub, Vimeo, TikTok video embeds)
                    if (request?.isForMainFrame != true) return false
                    val uri = request.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: ""
                    if (scheme == "blob" || scheme == "data" || scheme == "about") return false
                    val host = uri.host?.lowercase() ?: ""
                    // Open Google OAuth in Chrome Custom Tabs for policy compliance
                    if (host.endsWith("accounts.google.com") || host.endsWith("googleusercontent.com")) {
                        CustomTabsIntent.Builder()
                            .setShowTitle(true)
                            .build()
                            .launchUrl(this@MainActivity, uri)
                        return true
                    }
                    // Allow HopPic origin and embedded video/media hosts inside WebView
                    val allowedEmbedHosts = listOf(
                        "youtube.com",
                        "youtube-nocookie.com",
                        "youtu.be",
                        "coub.com",
                        "vimeo.com",
                        "player.vimeo.com",
                        "tiktok.com",
                        "giphy.com"
                    )
                    if (allowedEmbedHosts.any { host == it || host.endsWith(".$it") }) {
                        return false
                    }
                    val baseHost = Uri.parse(BuildConfig.HOPPIC_BASE_URL).host?.lowercase() ?: ""
                    if (baseHost.isNotEmpty() && host.isNotEmpty() && host != baseHost) {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            false
                        }
                    }
                    return false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    swipeRefresh.isRefreshing = false
                    if (url != null && !url.startsWith("about:blank")) {
                        offlineView.visibility = View.GONE
                        webView.visibility = View.VISIBLE
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        swipeRefresh.isRefreshing = false
                        showOfflineScreen()
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun getDefaultVideoPoster(): Bitmap {
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
                }

                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileUploadCallback?.onReceiveValue(null)
                    fileUploadCallback = filePathCallback
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(
                            Intent.EXTRA_MIME_TYPES,
                            arrayOf("video/mp4", "video/webm", "image/jpeg", "image/png", "image/webp", "image/gif")
                        )
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                    }
                    return try {
                        fileChooserLauncher.launch(Intent.createChooser(intent, "Select media for HopPic"))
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

                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                    if (view == null) return
                    if (fullscreenView != null) {
                        callback?.onCustomViewHidden()
                        return
                    }
                    fullscreenView = view
                    fullscreenCallback = callback
                    swipeRefresh.visibility = View.GONE
                    rootContainer.addView(
                        view,
                        FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                        )
                    )
                    enterImmersiveMode()
                }

                override fun onHideCustomView() {
                    exitFullscreenVideo()
                }
            }
        }

        offlineView = buildOfflineRetryView()
        swipeRefresh.addView(webView)
        swipeRefresh.setOnRefreshListener {
            checkForWebOtaSync(force = true)
            webView.reload()
        }

        rootContainer.addView(
            swipeRefresh,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        rootContainer.addView(
            offlineView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootContainer)

        // Android 15 (targetSdk 35) enforces edge-to-edge; pad for system bars so top tabs & bottom nav never clip
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            if (fullscreenView != null) {
                view.setPadding(0, 0, 0, 0)
            } else {
                val bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
                val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
                view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            }
            windowInsets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    fullscreenView != null -> exitFullscreenVideo()
                    webView.canGoBack() -> webView.goBack()
                    else -> finish()
                }
            }
        })

        val initialUrl = intent?.dataString?.takeIf { it.startsWith("http") } ?: BuildConfig.HOPPIC_BASE_URL
        webView.loadUrl(initialUrl)
        checkForWebOtaSync(force = true)
    }

    private fun buildOfflineRetryView(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(bgDark)
            setPadding(72, 72, 72, 72)
            visibility = View.GONE

            addView(TextView(this@MainActivity).apply {
                text = "You're offline"
                textSize = 22f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            })

            addView(TextView(this@MainActivity).apply {
                text = "Check your internet connection and tap Retry to reopen HopPic."
                textSize = 14f
                setTextColor(Color.parseColor("#9CC5FF"))
                gravity = Gravity.CENTER
                setPadding(0, 24, 0, 48)
            })

            addView(Button(this@MainActivity).apply {
                text = "Retry Connection"
                setTextColor(bgDark)
                setBackgroundColor(accentCyan)
                setPadding(56, 24, 56, 24)
                setOnClickListener {
                    offlineView.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                    webView.loadUrl(BuildConfig.HOPPIC_BASE_URL)
                }
            })
        }
    }

    private fun showOfflineScreen() {
        webView.visibility = View.GONE
        offlineView.visibility = View.VISIBLE
    }

    private fun enterImmersiveMode() {
        val controller = WindowInsetsControllerCompat(window, rootContainer)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    private fun exitFullscreenVideo() {
        fullscreenView?.let { rootContainer.removeView(it) }
        fullscreenView = null
        fullscreenCallback?.onCustomViewHidden()
        fullscreenCallback = null
        swipeRefresh.visibility = View.VISIBLE
        WindowInsetsControllerCompat(window, rootContainer).show(WindowInsetsCompat.Type.systemBars())
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        checkForWebOtaSync(force = false)
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        webView.onPause()
        super.onPause()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val url = intent.dataString
        if (!url.isNullOrBlank() && url.startsWith("http")) {
            webView.loadUrl(url)
        }
    }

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
                // Offline graceful fallback
            }
        }.start()
    }
}
