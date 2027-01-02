package com.hoppic.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class MainActivity : AppCompatActivity() {

    companion object {
        const val ACTION_CALL_ACTION_INTERNAL = "com.hoppic.app.INTERNAL_CALL_ACTION"
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var webView: WebView
    private var loadingView: LinearLayout? = null
    private lateinit var offlineView: LinearLayout
    private lateinit var offlineTitle: TextView
    private lateinit var offlineSubtitle: TextView
    private var fullscreenView: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingWebPermission: PermissionRequest? = null
    private var pendingCallAction: Pair<String, String>? = null
    private var pendingNativeAuth: Pair<String?, String?>? = null
    private var isWebPageReady = false
    private var lastManifestCheckMs: Long = 0L
    private var didAutoCacheReset = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var blankScreenWatchdog: Runnable? = null
    private var receiversRegistered = false

    private val bgDark = Color.parseColor("#121315")
    private val accentPrimary = Color.parseColor("#F5F6F7")
    private val accentText = Color.parseColor("#121315")
    private val mutedGrey = Color.parseColor("#9EA3AE")

    private val internalReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            when (intent.action) {
                ACTION_CALL_ACTION_INTERNAL -> {
                    val roomId = intent.getStringExtra(CallActionReceiver.EXTRA_ROOM_ID).orEmpty()
                    val action = intent.getStringExtra(CallActionReceiver.EXTRA_CALL_ACTION).orEmpty()
                    dispatchCallActionToWeb(action, roomId)
                }
                ScreenShareService.ACTION_STOPPED_BROADCAST -> {
                    webView.post {
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('hoppic-screenshare-stopped'));",
                            null
                        )
                    }
                }
            }
        }
    }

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
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            val req = pendingWebPermission
            pendingWebPermission = null
            if (req != null) {
                val allowed = mutableListOf<String>()
                for (res in req.resources) {
                    when (res) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                allowed.add(res)
                            }
                        }
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                allowed.add(res)
                            }
                        }
                        else -> allowed.add(res)
                    }
                }
                runOnUiThread {
                    if (allowed.isNotEmpty()) req.grant(allowed.toTypedArray()) else req.deny()
                }
            }
        }

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            webView.post {
                val status = if (granted) "granted" else "denied"
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('hoppic-notification-permission',{detail:'$status'}));",
                    null
                )
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Enable chrome://inspect debugging for fast diagnosis if WebView ever misbehaves
        WebView.setWebContentsDebuggingEnabled(true)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Use an opaque window background matching HopPic's default theme to avoid
        // Android 12-15 WebView compositor blending glitches over hardware video layers.
        window.setBackgroundDrawable(ColorDrawable(bgDark))
        window.decorView.setBackgroundColor(bgDark)

        // Direct WebView inside FrameLayout (NO SwipeRefreshLayout wrapper — fixes targetSdk 35
        // dropped/blank hardware compositor surfaces while video audio continues playing).
        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(bgDark)
        }

        webView = createConfiguredWebView()
        loadingView = buildLoadingView()
        offlineView = buildOfflineRetryView()

        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        loadingView?.let {
            rootContainer.addView(
                it,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }
        rootContainer.addView(
            offlineView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        setContentView(rootContainer)

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            if (fullscreenView != null) {
                view.setPadding(0, 0, 0, 0)
            } else {
                val bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
                )
                val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
                view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
                view.post {
                    if (!isFinishing && !isDestroyed) {
                        webView.requestLayout()
                        webView.invalidate()
                    }
                }
            }
            WindowInsetsCompat.CONSUMED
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

        ensureNotificationChannels()
        registerInternalReceivers()
        captureCallIntentExtras(intent)
        handleIncomingAuthDeepLink(intent)

        val initialUrl = intent?.dataString?.takeIf { it.startsWith("http") } ?: BuildConfig.HOPPIC_BASE_URL
        loadInitialUrl(initialUrl)
        checkForWebOtaSync(force = true)
    }

    private fun registerInternalReceivers() {
        if (receiversRegistered) return
        val filter = IntentFilter().apply {
            addAction(ACTION_CALL_ACTION_INTERNAL)
            addAction(ScreenShareService.ACTION_STOPPED_BROADCAST)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(internalReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(internalReceiver, filter)
        }
        receiversRegistered = true
    }

    private fun ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            nm.createNotificationChannel(
                NotificationChannel("hoppic_alerts", "HopPic Alerts", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Direct messages, mentions, and activity"
                }
            )
            nm.createNotificationChannel(
                NotificationChannel("hoppic_calls", "HopPic Calls", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Incoming HopPic voice and video calls"
                    enableVibration(true)
                }
            )
        }
    }

    private fun captureCallIntentExtras(intent: Intent?) {
        val action = intent?.getStringExtra(CallActionReceiver.EXTRA_CALL_ACTION)
        val roomId = intent?.getStringExtra(CallActionReceiver.EXTRA_ROOM_ID)
        if (!action.isNullOrBlank() && !roomId.isNullOrBlank()) {
            pendingCallAction = action to roomId
            dispatchCallActionToWeb(action, roomId)
        }
    }

    private fun dispatchCallActionToWeb(action: String, roomId: String) {
        val safeAction = JSONObject.quote(action)
        val safeRoom = JSONObject.quote(roomId)
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('hoppic-call-action',{detail:{action:$safeAction,roomId:$safeRoom}}));",
                null
            )
        }
    }

    private fun handleIncomingAuthDeepLink(intent: Intent?): Boolean {
        val uri = intent?.data ?: return false
        val handled = handleDeepLinkUri(uri)
        if (handled) {
            // Clear consumed auth deep link so rotation/recreation never replays the token.
            intent.data = null
        }
        return handled
    }

    private fun handleDeepLinkUri(uri: Uri): Boolean {
        if (!uri.scheme.equals("hoppic", ignoreCase = true) ||
            !uri.host.equals("open", ignoreCase = true)
        ) {
            return false
        }
        val rawToken = uri.getQueryParameter("auth_token")?.trim()
        val validToken = rawToken?.takeIf {
            Regex("^[A-Za-z0-9._-]{10,512}$").matches(it)
        }
        val rawError = uri.getQueryParameter("auth_error")?.trim()?.take(200)
        if (validToken != null || !rawError.isNullOrEmpty()) {
            if (isWebPageReady) {
                dispatchNativeAuthToWeb(validToken, rawError)
            } else {
                pendingNativeAuth = validToken to rawError
            }
        }
        return true
    }

    private fun dispatchNativeAuthToWeb(sessionToken: String?, authError: String?) {
        val safeToken = if (sessionToken != null) JSONObject.quote(sessionToken) else "null"
        val safeError = if (!authError.isNullOrEmpty()) JSONObject.quote(authError) else "null"
        webView.post {
            val js = buildString {
                append("(function(){")
                if (sessionToken != null) {
                    append("try{localStorage.setItem('hoppic_session_token',")
                    append(safeToken)
                    append(");}catch(e){}")
                }
                append("window.dispatchEvent(new CustomEvent('hoppic-native-auth',{detail:{sessionToken:")
                append(safeToken)
                append(",error:")
                append(safeError)
                append("}}));")
                append("})();")
            }
            webView.evaluateJavascript(js, null)
        }
    }

    private fun launchAuthCustomTab(uri: Uri) {
        try {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(this@MainActivity, uri)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri))
            } catch (_: Exception) {
            }
        }
    }

    private inner class HopPicJsBridge {
        @JavascriptInterface
        fun requestNotificationPermission(): String {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (granted) {
                    "granted"
                } else {
                    runOnUiThread {
                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                    "default"
                }
            } else {
                "granted"
            }
        }

        @JavascriptInterface
        fun getNotificationPermission(): String {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val granted = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (granted) "granted" else "default"
            } else {
                "granted"
            }
        }

        @JavascriptInterface
        fun showNotification(title: String, body: String) {
            if (!canPostNotifications()) return
            val notif = NotificationCompat.Builder(this@MainActivity, "hoppic_alerts")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title.take(80))
                .setContentText(body.take(200))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .build()
            try {
                NotificationManagerCompat.from(this@MainActivity)
                    .notify((System.currentTimeMillis() and 0x7fffffff).toInt(), notif)
            } catch (_: SecurityException) {
            }
        }

        @JavascriptInterface
        fun showIncomingCallNotification(roomId: String, callerName: String, mode: String) {
            if (!canPostNotifications()) return
            val openIntent = Intent(this@MainActivity, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = PendingIntent.getActivity(
                this@MainActivity,
                10,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val acceptIntent = Intent(this@MainActivity, CallActionReceiver::class.java).apply {
                action = CallActionReceiver.ACTION_ACCEPT
                putExtra(CallActionReceiver.EXTRA_ROOM_ID, roomId)
            }
            val acceptPending = PendingIntent.getBroadcast(
                this@MainActivity,
                11,
                acceptIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val declineIntent = Intent(this@MainActivity, CallActionReceiver::class.java).apply {
                action = CallActionReceiver.ACTION_DECLINE
                putExtra(CallActionReceiver.EXTRA_ROOM_ID, roomId)
            }
            val declinePending = PendingIntent.getBroadcast(
                this@MainActivity,
                12,
                declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val label = if (mode == "video") "Incoming video call" else "Incoming voice call"
            val notif = NotificationCompat.Builder(this@MainActivity, "hoppic_calls")
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setContentTitle(callerName.take(60))
                .setContentText(label)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(openPending)
                .setFullScreenIntent(openPending, true)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePending)
                .addAction(android.R.drawable.sym_action_call, "Accept", acceptPending)
                .build()

            try {
                NotificationManagerCompat.from(this@MainActivity)
                    .notify(CallActionReceiver.CALL_NOTIF_ID, notif)
            } catch (_: SecurityException) {
            }
        }

        @JavascriptInterface
        fun cancelIncomingCallNotification() {
            NotificationManagerCompat.from(this@MainActivity).cancel(CallActionReceiver.CALL_NOTIF_ID)
        }

        @JavascriptInterface
        fun startScreenShareService() {
            runOnUiThread {
                val intent = Intent(this@MainActivity, ScreenShareService::class.java).apply {
                    action = ScreenShareService.ACTION_START
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(intent)
                } else {
                    startService(intent)
                }
            }
        }

        @JavascriptInterface
        fun stopScreenShareService() {
            runOnUiThread {
                val intent = Intent(this@MainActivity, ScreenShareService::class.java).apply {
                    action = ScreenShareService.ACTION_STOP
                }
                startService(intent)
            }
        }

        @JavascriptInterface
        fun openAuthTab(url: String) {
            val uri = try {
                Uri.parse(url.trim())
            } catch (_: Exception) {
                return
            }
            val scheme = uri.scheme?.lowercase() ?: ""
            if (scheme != "https" && scheme != "http") return
            val host = uri.host?.lowercase() ?: return
            val baseHost = Uri.parse(BuildConfig.HOPPIC_BASE_URL).host?.lowercase() ?: ""
            val allowed = (baseHost.isNotEmpty() && host == baseHost) ||
                host.endsWith("accounts.google.com")
            if (!allowed) return
            runOnUiThread {
                launchAuthCustomTab(uri)
            }
        }

        private fun canPostNotifications(): Boolean {
            return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(): WebView {
        return WebView(this).apply {
            setBackgroundColor(bgDark)
            // Keep WebView in standard hardware-accelerated rendering mode (default LAYER_TYPE_NONE)
            // so Chromium owns its compositor surface cleanly without blanking video layers.
            overScrollMode = View.OVER_SCROLL_NEVER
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
            addJavascriptInterface(HopPicJsBridge(), "HopPicAndroid")

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    if (request?.isForMainFrame != true) return false
                    val uri = request.url ?: return false
                    val scheme = uri.scheme?.lowercase() ?: ""
                    if (scheme == "blob" || scheme == "data" || scheme == "about") return false
                    if (scheme == "hoppic" && uri.host.equals("open", ignoreCase = true)) {
                        return handleDeepLinkUri(uri)
                    }
                    val host = uri.host?.lowercase() ?: ""
                    val baseHost = Uri.parse(BuildConfig.HOPPIC_BASE_URL).host?.lowercase() ?: ""
                    val isHoppicAuthStart =
                        baseHost.isNotEmpty() &&
                            host == baseHost &&
                            (uri.path?.startsWith("/auth/google/start") == true)
                    if (
                        isHoppicAuthStart ||
                        host.endsWith("accounts.google.com") ||
                        host.endsWith("googleusercontent.com")
                    ) {
                        val targetUri = if (isHoppicAuthStart && uri.getQueryParameter("client").isNullOrBlank()) {
                            uri.buildUpon().appendQueryParameter("client", "android").build()
                        } else {
                            uri
                        }
                        launchAuthCustomTab(targetUri)
                        return true
                    }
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

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    isWebPageReady = false
                    offlineView.visibility = View.GONE
                    scheduleBlankScreenWatchdog(url ?: BuildConfig.HOPPIC_BASE_URL)
                }

                override fun onPageCommitVisible(view: WebView?, url: String?) {
                    super.onPageCommitVisible(view, url)
                    kickCompositorRepaint(view)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (url != null && !url.startsWith("about:blank")) {
                        isWebPageReady = true
                        kickCompositorRepaint(view)
                        verifyPageRendered(view, url)
                        pendingCallAction?.let { (action, roomId) ->
                            pendingCallAction = null
                            dispatchCallActionToWeb(action, roomId)
                        }
                        pendingNativeAuth?.let { (token, err) ->
                            pendingNativeAuth = null
                            dispatchNativeAuthToWeb(token, err)
                        }
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame == true) {
                        cancelBlankScreenWatchdog()
                        showOfflineScreen(
                            "Unable to load HopPic",
                            "Check your internet connection and tap Retry."
                        )
                    }
                }

                override fun onReceivedHttpError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    errorResponse: WebResourceResponse?
                ) {
                    if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 200) >= 400) {
                        cancelBlankScreenWatchdog()
                        showOfflineScreen(
                            "HopPic is temporarily unavailable",
                            "Server returned HTTP ${errorResponse?.statusCode}. Tap Retry to reconnect."
                        )
                    }
                }

                override fun onReceivedSslError(
                    view: WebView?,
                    handler: SslErrorHandler?,
                    error: SslError?
                ) {
                    handler?.cancel()
                    cancelBlankScreenWatchdog()
                    showOfflineScreen(
                        "Secure connection failed",
                        "Could not verify the SSL certificate. Check your date/time or network and retry."
                    )
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        cancelBlankScreenWatchdog()
                        rootContainer.removeView(view)
                        view?.destroy()
                        webView = createConfiguredWebView()
                        rootContainer.addView(
                            webView,
                            0,
                            FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                        )
                        forceFreshReload(BuildConfig.HOPPIC_BASE_URL)
                        return true
                    }
                    return false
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
                    val neededAndroidPerms = mutableListOf<String>()
                    val immediatelyGrant = mutableListOf<String>()
                    for (res in request.resources) {
                        when (res) {
                            PermissionRequest.RESOURCE_VIDEO_CAPTURE -> {
                                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                                    immediatelyGrant.add(res)
                                } else {
                                    neededAndroidPerms.add(Manifest.permission.CAMERA)
                                }
                            }
                            PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                    immediatelyGrant.add(res)
                                } else {
                                    neededAndroidPerms.add(Manifest.permission.RECORD_AUDIO)
                                }
                            }
                            else -> immediatelyGrant.add(res)
                        }
                    }
                    if (neededAndroidPerms.isEmpty()) {
                        runOnUiThread {
                            if (immediatelyGrant.isNotEmpty()) request.grant(immediatelyGrant.toTypedArray())
                            else request.deny()
                        }
                    } else {
                        pendingWebPermission = request
                        mediaPermissionLauncher.launch(neededAndroidPerms.distinct().toTypedArray())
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
                    webView.visibility = View.GONE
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
    }

    private fun kickCompositorRepaint(view: WebView?) {
        val target = view ?: return
        target.post {
            if (!isFinishing && !isDestroyed) {
                target.requestLayout()
                target.invalidate()
            }
        }
    }

    private fun removeLoadingOverlay() {
        loadingView?.let { lv ->
            lv.animate().cancel()
            lv.visibility = View.GONE
            rootContainer.removeView(lv)
        }
        loadingView = null
    }

    private fun loadInitialUrl(url: String) {
        if (loadingView == null) {
            loadingView = buildLoadingView().also {
                rootContainer.addView(
                    it,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                )
            }
        }
        loadingView?.visibility = View.VISIBLE
        offlineView.visibility = View.GONE
        webView.visibility = View.VISIBLE
        webView.loadUrl(url)
        scheduleBlankScreenWatchdog(url)
    }

    private fun forceFreshReload(url: String) {
        cancelBlankScreenWatchdog()
        offlineView.visibility = View.GONE
        webView.visibility = View.VISIBLE
        webView.evaluateJavascript(
            """
            (function(){
              try {
                if ('serviceWorker' in navigator) {
                  navigator.serviceWorker.getRegistrations().then(function(rs){ rs.forEach(function(r){ r.unregister(); }); });
                }
                if ('caches' in window) {
                  caches.keys().then(function(ks){ ks.forEach(function(k){ caches.delete(k); }); });
                }
              } catch(e){}
            })();
            """.trimIndent(),
            null
        )
        webView.clearCache(true)
        webView.settings.cacheMode = WebSettings.LOAD_NO_CACHE
        webView.loadUrl(url)
        mainHandler.postDelayed({
            if (!isFinishing && !isDestroyed) {
                webView.settings.cacheMode = WebSettings.LOAD_DEFAULT
            }
        }, 4000L)
        scheduleBlankScreenWatchdog(url)
    }

    private fun verifyPageRendered(view: WebView?, url: String, attempt: Int = 0) {
        val target = view ?: return
        target.evaluateJavascript(
            "(function(){var r=document.getElementById('root');if(!r||r.childElementCount===0)return '0';var rect=r.getBoundingClientRect();return rect.height>20?'1':'0';})()"
        ) { result ->
            if (isFinishing || isDestroyed) return@evaluateJavascript
            if (result == "\"1\"" || result == "1") {
                cancelBlankScreenWatchdog()
                removeLoadingOverlay()
                offlineView.visibility = View.GONE
                webView.visibility = View.VISIBLE
                webView.alpha = 1f
                kickCompositorRepaint(target)
                // Second frame nudge for older Mali/Adreno GPUs after initial DOM commit
                mainHandler.postDelayed({ kickCompositorRepaint(target) }, 350L)
            } else if (attempt < 6) {
                mainHandler.postDelayed({ verifyPageRendered(target, url, attempt + 1) }, 900L)
            } else if (!didAutoCacheReset) {
                didAutoCacheReset = true
                forceFreshReload(url)
            } else {
                showOfflineScreen(
                    "App failed to finish loading",
                    "We cleared stale cache automatically. Tap Retry to reload HopPic."
                )
            }
        }
    }

    private fun scheduleBlankScreenWatchdog(url: String) {
        cancelBlankScreenWatchdog()
        val runnable = Runnable {
            if (isFinishing || isDestroyed) return@Runnable
            verifyPageRendered(webView, url, attempt = 6)
        }
        blankScreenWatchdog = runnable
        mainHandler.postDelayed(runnable, 12_000L)
    }

    private fun cancelBlankScreenWatchdog() {
        blankScreenWatchdog?.let { mainHandler.removeCallbacks(it) }
        blankScreenWatchdog = null
    }

    private fun buildLoadingView(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(bgDark)
            setPadding(72, 72, 72, 72)

            addView(ProgressBar(this@MainActivity).apply {
                isIndeterminate = true
            })

            addView(TextView(this@MainActivity).apply {
                text = "Loading HopPic..."
                textSize = 14f
                setTextColor(mutedGrey)
                gravity = Gravity.CENTER
                setPadding(0, 28, 0, 0)
            })
        }
    }

    private fun buildOfflineRetryView(): LinearLayout {
        offlineTitle = TextView(this@MainActivity).apply {
            text = "You're offline"
            textSize = 22f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }
        offlineSubtitle = TextView(this@MainActivity).apply {
            text = "Check your internet connection and tap Retry to reopen HopPic."
            textSize = 14f
            setTextColor(mutedGrey)
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 48)
        }

        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(bgDark)
            setPadding(72, 72, 72, 72)
            visibility = View.GONE

            addView(offlineTitle)
            addView(offlineSubtitle)

            addView(Button(this@MainActivity).apply {
                text = "Retry Connection"
                setTextColor(accentText)
                setBackgroundColor(accentPrimary)
                setPadding(56, 24, 56, 24)
                setOnClickListener {
                    didAutoCacheReset = false
                    forceFreshReload(BuildConfig.HOPPIC_BASE_URL)
                }
            })
        }
    }

    private fun showOfflineScreen(title: String, subtitle: String) {
        removeLoadingOverlay()
        webView.visibility = View.GONE
        offlineTitle.text = title
        offlineSubtitle.text = subtitle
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
        webView.visibility = View.VISIBLE
        WindowInsetsControllerCompat(window, rootContainer).show(WindowInsetsCompat.Type.systemBars())
        kickCompositorRepaint(webView)
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        kickCompositorRepaint(webView)
        checkForWebOtaSync(force = false)
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        // Keep WebView JS & audio alive while screen sharing foreground service is active
        super.onPause()
    }

    override fun onDestroy() {
        cancelBlankScreenWatchdog()
        if (receiversRegistered) {
            try {
                unregisterReceiver(internalReceiver)
            } catch (_: Exception) {
            }
            receiversRegistered = false
        }
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureCallIntentExtras(intent)
        if (handleIncomingAuthDeepLink(intent)) {
            return
        }
        val url = intent.dataString
        if (!url.isNullOrBlank() && url.startsWith("http")) {
            loadInitialUrl(url)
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
                                didAutoCacheReset = false
                                forceFreshReload(BuildConfig.HOPPIC_BASE_URL)
                            }
                        } else if (saved == null) {
                            prefs.edit().putString("last_web_version", latestVersion).apply()
                        }
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
            }
        }.start()
    }
}
