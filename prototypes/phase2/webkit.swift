// 窓を出さずに、WebKit（Safari と同じ仕組み）で、製品のページを開き、渡した JavaScript の答えを書き出す。オーナーの Safari には触れない。
// 使い方: swift webkit.swift <URL> <JavaScript のファイル>
import WebKit
let arguments = CommandLine.arguments
final class Loader: NSObject, WKNavigationDelegate {
  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
      view.callAsyncJavaScript(try! String(contentsOfFile: arguments[2], encoding: .utf8), arguments: [:], in: nil, in: .page) { result in
        switch result { case .success(let value): print(value); case .failure(let error): print("誤り", error) }
        exit(0)
      }
    }
  }
  func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { print("開けない", error); exit(1) }
}
let configuration = WKWebViewConfiguration(); configuration.websiteDataStore = .nonPersistent()
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 800), configuration: configuration), loader = Loader()
view.navigationDelegate = loader; view.load(URLRequest(url: URL(string: arguments[1])!))
DispatchQueue.main.asyncAfter(deadline: .now() + 50) { print("時間切れ"); exit(1) }
RunLoop.main.run()
