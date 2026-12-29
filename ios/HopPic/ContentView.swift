import SwiftUI
import WebKit

final class HopPicSyncModel: ObservableObject {
    // Set to your live deployed HopPic URL before signing & archiving
    static let baseUrlString = Bundle.main.object(forInfoDictionaryKey: "HOPPIC_BASE_URL") as? String
        ?? "https://hoppic.kaydankotze17.workers.dev"

    @Published var reloadNonce: UUID = UUID()
    private var lastCheckedAt: Date = .distantPast

    func checkWebOtaSync(force: Bool) {
        let now = Date()
        if !force && now.timeIntervalSince(lastCheckedAt) < 180 {
            return
        }
        lastCheckedAt = now

        guard let url = URL(string: "\(Self.baseUrlString.trimmingCharacters(in: CharacterSet(charactersIn: "/")))/api/apps/manifest") else {
            return
        }

        var request = URLRequest(url: url)
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        request.timeoutInterval = 6

        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            guard
                let http = response as? HTTPURLResponse,
                (200...299).contains(http.statusCode),
                let data = data,
                let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                let latestVersion = obj["version"] as? String,
                !latestVersion.isEmpty
            else { return }

            let key = "hoppic_ios_web_version"
            let defaults = UserDefaults.standard
            let saved = defaults.string(forKey: key)

            if let saved = saved, saved != latestVersion {
                defaults.set(latestVersion, forKey: key)
                DispatchQueue.main.async {
                    let dataTypes = Set([
                        WKWebsiteDataTypeDiskCache,
                        WKWebsiteDataTypeMemoryCache,
                        WKWebsiteDataTypeServiceWorkerRegistrations,
                    ])
                    WKWebsiteDataStore.default().removeData(ofTypes: dataTypes, modifiedSince: .distantPast) {
                        self?.reloadNonce = UUID()
                    }
                }
            } else if saved == nil {
                defaults.set(latestVersion, forKey: key)
            }
        }.resume()
    }
}

struct ContentView: View {
    @ObservedObject var syncModel: HopPicSyncModel

    var body: some View {
        HopPicWebView(
            url: URL(string: HopPicSyncModel.baseUrlString)!,
            reloadNonce: syncModel.reloadNonce
        )
        .background(Color(red: 7/255, green: 20/255, blue: 38/255))
        .ignoresSafeArea(.container, edges: .bottom)
        .onAppear {
            syncModel.checkWebOtaSync(force: true)
        }
    }
}

struct HopPicWebView: UIViewRepresentable {
    let url: URL
    let reloadNonce: UUID

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 HopPicIOS/1.1.0"
        webView.backgroundColor = UIColor(red: 7/255, green: 20/255, blue: 38/255, alpha: 1)
        webView.isOpaque = false
        webView.scrollView.bounces = true
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator

        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addTarget(context.coordinator, action: #selector(Coordinator.handleRefresh(_:)), for: .valueChanged)
        webView.scrollView.refreshControl = refresh
        context.coordinator.webView = webView

        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        if context.coordinator.lastNonce != reloadNonce {
            context.coordinator.lastNonce = reloadNonce
            uiView.reload()
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        weak var webView: WKWebView?
        var lastNonce: UUID?

        @objc func handleRefresh(_ sender: UIRefreshControl) {
            webView?.reload()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
                sender.endRefreshing()
            }
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            if let reqUrl = navigationAction.request.url,
               let host = reqUrl.host,
               (host.hasSuffix("accounts.google.com") || host.hasSuffix("googleusercontent.com")) {
                UIApplication.shared.open(reqUrl)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }
    }
}
