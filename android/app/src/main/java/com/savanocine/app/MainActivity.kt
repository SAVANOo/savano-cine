package com.savanocine.app

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.view.View
import android.webkit.CookieManager
import android.webkit.URLUtil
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
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import android.os.Build
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private val executor = Executors.newSingleThreadExecutor()
    private var lastBackPressedAt = 0L

    private lateinit var webView: WebView
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var offlineOverlay: LinearLayout
    private lateinit var offlineDetail: TextView
    private lateinit var retryButton: Button
    private lateinit var changeServerButton: Button

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var serverUrl: String = ConnectActivity.DEFAULT_SERVER_URL
    private var localMode: Boolean = false
    private var localServer: LocalServer? = null

    private val requestVideoPermission =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { /* library re-query is lazy */ }

    private val pickSafFolder =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val uri = result.data?.data
            if (result.resultCode == RESULT_OK && uri != null) {
                val adopted = SafLibrary(applicationContext).adoptTree(uri)
                Toast.makeText(
                    this,
                    if (adopted) "Pasta adicionada ao acervo local" else "Não foi possível salvar o acesso à pasta",
                    Toast.LENGTH_SHORT
                ).show()
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('savano:saf-updated',{detail:{ok:$adopted}}))",
                    null
                )
            }
        }

    /** JS bridge used by the web UI to open the native folder picker (SAF). */
    inner class NativeBridge {
        @android.webkit.JavascriptInterface
        fun pickFolder() {
            runOnUiThread {
                if (!localMode) {
                    Toast.makeText(this@MainActivity, "Escolher pasta está disponível no modo local.", Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Escolher pasta de vídeos")
                    .setMessage(
                        "O Android vai abrir o seletor de arquivos (parecido com a galeria).\n\n" +
                            "1. Navegue até a pasta dos vídeos.\n" +
                            "2. Toque em \"Usar esta pasta\" (ou \"Permitir\" / \"Concluir\").\n" +
                            "3. O Savano Cine passa a ler os vídeos e as legendas .srt/.vtt dessa pasta."
                    )
                    .setPositiveButton("Abrir seletor") { _, _ ->
                        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                            addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                                    Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
                            )
                        }
                        runCatching { pickSafFolder.launch(intent) }
                    }
                    .setNegativeButton("Cancelar", null)
                    .show()
            }
        }

        @android.webkit.JavascriptInterface
        fun platform(): String = if (localMode) "android-local" else "android-remote"

        /** Opens Media3/ExoPlayer for codecs the WebView may not decode (MKV/HEVC/AC3). */
        @android.webkit.JavascriptInterface
        fun openNativePlayer(
            url: String,
            title: String,
            startSec: Double,
            subtitleUrl: String,
            profileId: String,
            mediaKey: String = "",
        ) {
            runOnUiThread {
                val base = serverUrl.substringBefore("?")
                // The web player sends relative paths ("/api/media/..."): resolve against the local server.
                val absolute = if (url.startsWith("/")) "$base$url" else url
                val intent = Intent(this@MainActivity, NativePlayerActivity::class.java).apply {
                    putExtra(NativePlayerActivity.EXTRA_URL, absolute)
                    putExtra(NativePlayerActivity.EXTRA_TITLE, title)
                    putExtra(NativePlayerActivity.EXTRA_START_SEC, startSec)
                    putExtra(NativePlayerActivity.EXTRA_SUBTITLE_URL, subtitleUrl)
                    putExtra(NativePlayerActivity.EXTRA_MEDIA_KEY, mediaKey.ifBlank { absolute.take(240) })
                    putExtra(NativePlayerActivity.EXTRA_PROFILE_ID, profileId)
                    putExtra(NativePlayerActivity.EXTRA_SERVER_URL, base)
                    putExtra(NativePlayerActivity.EXTRA_TOKEN, LocalServer.tokenFor(applicationContext))
                }
                runCatching { startActivity(intent) }
            }
        }

        @android.webkit.JavascriptInterface
        fun openConnectionSettings() {
            runOnUiThread {
                getSharedPreferences(ConnectActivity.PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putBoolean(ConnectActivity.KEY_LOCAL_MODE, false)
                    .apply()
                startActivity(
                    Intent(this@MainActivity, ConnectActivity::class.java)
                        .putExtra(ConnectActivity.EXTRA_SKIP_AUTO, true)
                )
                finish()
            }
        }

        @android.webkit.JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                startActivity(
                    Intent(
                        android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:$packageName")
                    )
                )
            }
        }
    }

    /** Minimal bridge for remote mode: no native player, no folder picker. */
    inner class RemoteBridge {
        @android.webkit.JavascriptInterface
        fun platform(): String = "android-remote"

        @android.webkit.JavascriptInterface
        fun openConnectionSettings() {
            runOnUiThread {
                getSharedPreferences(ConnectActivity.PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putBoolean(ConnectActivity.KEY_LOCAL_MODE, false)
                    .apply()
                startActivity(
                    Intent(this@MainActivity, ConnectActivity::class.java)
                        .putExtra(ConnectActivity.EXTRA_SKIP_AUTO, true)
                )
                finish()
            }
        }

        @android.webkit.JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                startActivity(
                    Intent(
                        android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        android.net.Uri.parse("package:$packageName")
                    )
                )
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        val prefs = getSharedPreferences(ConnectActivity.PREFS_NAME, MODE_PRIVATE)
        localMode = intent.getBooleanExtra(EXTRA_LOCAL_MODE, false) ||
            (intent.getStringExtra(EXTRA_SERVER_URL).isNullOrBlank() && prefs.getBoolean(ConnectActivity.KEY_LOCAL_MODE, false))

        if (localMode) {
            val token = LocalServer.tokenFor(applicationContext)
            var started: LocalServer? = null
            var activePort = LocalServer.DEFAULT_PORT
            for (candidate in LocalServer.DEFAULT_PORT until LocalServer.DEFAULT_PORT + 5) {
                val candidateServer = LocalServer(applicationContext, candidate, token)
                val ok = runCatching {
                    candidateServer.start(2500, false)
                    true
                }.getOrDefault(false)
                if (ok) {
                    started = candidateServer
                    activePort = candidate
                    break
                }
                runCatching { candidateServer.stop() }
            }
            if (started == null) {
                localMode = false
                Toast.makeText(this, "Não foi possível iniciar o modo local (porta ocupada).", Toast.LENGTH_LONG).show()
                startActivity(
                    Intent(this, ConnectActivity::class.java)
                        .putExtra(ConnectActivity.EXTRA_SKIP_AUTO, true)
                )
                finish()
                return
            } else {
                localServer = started
                serverUrl = "http://127.0.0.1:$activePort/?token=$token"
                // Optional Go torrent engine (arm64/x86_64): enabled when the AAR is present.
                Thread { runCatching { TorrentBridge.start(applicationContext) } }.start()
                Toast.makeText(this, "Modo local ativo (porta $activePort)", Toast.LENGTH_SHORT).show()
            }
        }
        if (!localMode) {
            serverUrl = intent.getStringExtra(EXTRA_SERVER_URL)
                ?: prefs.getString(ConnectActivity.KEY_SERVER_URL, ConnectActivity.DEFAULT_SERVER_URL)
                ?: ConnectActivity.DEFAULT_SERVER_URL
        }

        webView = findViewById(R.id.webView)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)
        offlineOverlay = findViewById(R.id.offlineOverlay)
        offlineDetail = findViewById(R.id.offlineDetail)
        retryButton = findViewById(R.id.retryButton)
        changeServerButton = findViewById(R.id.changeServerButton)

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, false)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            useWideViewPort = true
            loadWithOverviewMode = true
        }

        // Local gets the full bridge; remote gets only connection/settings helpers.
        webView.addJavascriptInterface(if (localMode) NativeBridge() else RemoteBridge(), "SavanoNative")

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                swipeRefresh.isRefreshing = false
                offlineOverlay.visibility = View.GONE
                // Keep external links inside the app only for the Savano origin.
                view?.evaluateJavascript(
                    "(function(){try{document.querySelectorAll('a[target=_blank]').forEach(function(a){a.target='_self'})}catch(e){}})()",
                    null
                )
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val target = request?.url ?: return false
                val scheme = target.scheme?.lowercase().orEmpty()
                if (scheme != "http" && scheme != "https") {
                    return openExternal(target)
                }
                val serverHost = runCatching { URL(serverUrl).host }.getOrNull()
                val isSavanoHost = target.host == serverHost ||
                    (localMode && (target.host == "127.0.0.1" || target.host == "localhost"))
                return if (isSavanoHost) false else openExternal(target)
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request?.isForMainFrame == true) {
                    swipeRefresh.isRefreshing = false
                    offlineDetail.text = if (localMode) {
                        "O modo local encontrou um erro. Volte e tente abrir novamente."
                    } else {
                        "Não foi possível alcançar $serverUrl.\nAbra o Savano Cine no PC e tente novamente."
                    }
                    offlineOverlay.visibility = View.VISIBLE
                }
            }

            override fun onRenderProcessGone(view: WebView?, detail: android.webkit.RenderProcessGoneDetail?): Boolean {
                Toast.makeText(this@MainActivity, "O visualizador reiniciou. Abra o app novamente.", Toast.LENGTH_LONG).show()
                finish()
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) return
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fullscreenContainer.addView(view)
                fullscreenContainer.visibility = View.VISIBLE
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                toggleSystemBars(false)
            }

            override fun onHideCustomView() {
                val view = customView ?: return
                fullscreenContainer.removeView(view)
                fullscreenContainer.visibility = View.GONE
                customView = null
                customViewCallback?.onCustomViewHidden()
                customViewCallback = null
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                toggleSystemBars(true)
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                val request = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimetype)
                    addRequestHeader("User-Agent", userAgent)
                    val filename = URLUtil.guessFileName(url, contentDisposition, mimetype)
                    setTitle(filename)
                    setDescription("Baixando legenda / arquivo do Savano Cine")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(request)
                Toast.makeText(this, "Download iniciado na pasta Downloads", Toast.LENGTH_SHORT).show()
            } catch (_: Exception) {
                Toast.makeText(this, "Não foi possível baixar o arquivo", Toast.LENGTH_SHORT).show()
            }
        }

        swipeRefresh.setOnRefreshListener {
            webView.reload()
        }

        retryButton.setOnClickListener {
            offlineOverlay.visibility = View.GONE
            webView.loadUrl(serverUrl)
        }

        changeServerButton.setOnClickListener {
            getSharedPreferences(ConnectActivity.PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putBoolean(ConnectActivity.KEY_LOCAL_MODE, false)
                .apply()
            val intent = Intent(this, ConnectActivity::class.java)
            intent.putExtra(ConnectActivity.EXTRA_SKIP_AUTO, true)
            startActivity(intent)
            finish()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    webView.webChromeClient?.onHideCustomView()
                    return
                }
                if (webView.canGoBack()) {
                    webView.goBack()
                    return
                }
                val now = System.currentTimeMillis()
                if (now - lastBackPressedAt < 2000L) {
                    finish()
                } else {
                    lastBackPressedAt = now
                    Toast.makeText(
                        this@MainActivity,
                        "Deslize ou pressione voltar novamente para sair",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        })

        webView.loadUrl(serverUrl)
        if (localMode) requestDeviceLibraryPermission()
        if (!localMode) checkAppUpdate()
    }

    private fun requestDeviceLibraryPermission() {
        val permissions = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            permissions.add(android.Manifest.permission.READ_MEDIA_VIDEO)
            permissions.add("android.permission.READ_MEDIA_VISUAL_USER_SELECTED")
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            permissions.add(android.Manifest.permission.READ_MEDIA_VIDEO)
        } else {
            permissions.add(android.Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        val missing = permissions.filter {
            checkSelfPermission(it) != android.content.pm.PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) requestVideoPermission.launch(missing.toTypedArray())
    }

    override fun onDestroy() {
        TorrentBridge.stop()
        localServer?.shutdown()
        localServer = null
        executor.shutdownNow()
        super.onDestroy()
    }

    private fun openExternal(uri: android.net.Uri): Boolean {
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: Exception) {
            Toast.makeText(this, "Nenhum app disponível para abrir este link.", Toast.LENGTH_SHORT).show()
            true
        }
    }

    private fun checkAppUpdate() {
        executor.execute {
            try {
                val conn = (URL("$serverUrl/api/android/version").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 3000
                    readTimeout = 3000
                }
                if (conn.responseCode in 200..299) {
                    val body = conn.inputStream.bufferedReader().readText()
                    val json = JSONObject(body)
                    val remoteCode = json.optInt("versionCode", 0)
                    val remoteName = json.optString("versionName", "")
                    val apkPath = json.optString("apkUrl", "/api/android/apk")
                    if (remoteCode > BuildConfig.VERSION_CODE) {
                        runOnUiThread {
                            AlertDialog.Builder(this)
                                .setTitle("Atualização disponível (v$remoteName)")
                                .setMessage("Uma nova versão do Savano Cine Android está pronta no seu servidor.")
                                .setPositiveButton("Baixar APK") { _, _ ->
                                    val fullUrl = if (apkPath.startsWith("http")) apkPath else "$serverUrl$apkPath"
                                    val req = DownloadManager.Request(Uri.parse(fullUrl)).apply {
                                        setMimeType("application/vnd.android.package-archive")
                                        setTitle("SavanoCine-v$remoteName.apk")
                                        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "SavanoCine-v$remoteName.apk")
                                    }
                                    val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                                    dm.enqueue(req)
                                    Toast.makeText(this, "Download iniciado em Downloads", Toast.LENGTH_LONG).show()
                                }
                                .setNegativeButton("Depois", null)
                                .show()
                        }
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
                // ignore update check failures
            }
        }
    }

    private fun toggleSystemBars(show: Boolean) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (show) {
            controller.show(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    companion object {
        const val EXTRA_SERVER_URL = "server_url"
        const val EXTRA_LOCAL_MODE = "local_mode"
    }
}
