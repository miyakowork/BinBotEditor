import AppKit
import Foundation
import SwiftUI
import Translation

public typealias BinBotTranslationCallback = @convention(c) (
    UnsafePointer<CChar>?,
    UnsafeMutableRawPointer?
) -> Void

private struct BridgeRequest: Decodable {
    let operation: String
    let text: String?
    let sourceLanguage: String?
    let targetLanguage: String?
}

@available(macOS 15.0, *)
@MainActor
private final class TranslationHostModel: ObservableObject {
    @Published var configuration: TranslationSession.Configuration?

    private struct PendingTranslation {
        let text: String
        let callback: BinBotTranslationCallback
        let context: UnsafeMutableRawPointer?
    }

    private var pending: PendingTranslation?

    func translate(
        text: String,
        sourceLanguage: String?,
        targetLanguage: String?,
        callback: @escaping BinBotTranslationCallback,
        context: UnsafeMutableRawPointer?
    ) {
        if let previous = pending {
            deliverError(
                code: "cancelled",
                message: "翻译请求已被新的请求替换。",
                callback: previous.callback,
                context: previous.context
            )
        }

        pending = PendingTranslation(text: text, callback: callback, context: context)

        let source = sourceLanguage.map { Locale.Language(identifier: $0) }
        let target = targetLanguage.map { Locale.Language(identifier: $0) }
        if let current = configuration,
           current.source == source,
           current.target == target {
            configuration?.invalidate()
        } else {
            configuration = TranslationSession.Configuration(source: source, target: target)
        }
    }

    func perform(using session: TranslationSession) async {
        guard let request = pending else { return }
        pending = nil

        do {
            let response = try await session.translate(request.text)
            deliver(
                [
                    "ok": true,
                    "text": response.targetText,
                    "sourceLanguage": response.sourceLanguage.minimalIdentifier,
                    "targetLanguage": response.targetLanguage.minimalIdentifier,
                ],
                callback: request.callback,
                context: request.context
            )
        } catch {
            deliverError(
                code: translationErrorCode(error),
                message: translationErrorMessage(error),
                callback: request.callback,
                context: request.context
            )
        }
    }
}

@available(macOS 15.0, *)
private struct TranslationHostView: View {
    @ObservedObject var model: TranslationHostModel

    var body: some View {
        Color.clear
            .translationTask(model.configuration) { session in
                await model.perform(using: session)
            }
    }
}

private final class PassthroughView: NSView {
    override func hitTest(_ point: NSPoint) -> NSView? {
        nil
    }
}

@available(macOS 15.0, *)
@MainActor
private final class TranslationBridgeService {
    static let shared = TranslationBridgeService()

    private let model = TranslationHostModel()
    private weak var attachedWindow: NSWindow?
    private var containerView: PassthroughView?

    func attach(to window: NSWindow) {
        if attachedWindow === window, containerView?.superview != nil {
            return
        }

        containerView?.removeFromSuperview()
        guard let contentView = window.contentView else { return }

        let container = PassthroughView(frame: contentView.bounds)
        container.autoresizingMask = [.width, .height]
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor.clear.cgColor

        let hostingView = NSHostingView(rootView: TranslationHostView(model: model))
        hostingView.frame = container.bounds
        hostingView.autoresizingMask = [.width, .height]
        container.addSubview(hostingView)
        contentView.addSubview(container, positioned: .above, relativeTo: nil)

        attachedWindow = window
        containerView = container
    }

    func handle(
        _ request: BridgeRequest,
        callback: @escaping BinBotTranslationCallback,
        context: UnsafeMutableRawPointer?
    ) {
        switch request.operation {
        case "capability":
            let version = ProcessInfo.processInfo.operatingSystemVersion
            deliver(
                [
                    "ok": true,
                    "available": true,
                    "bridgeReady": containerView?.superview != nil,
                    "minimumSystemVersion": "15.0",
                    "systemVersion": "\(version.majorVersion).\(version.minorVersion).\(version.patchVersion)",
                ],
                callback: callback,
                context: context
            )
        case "languages":
            Task { @MainActor in
                let availability = LanguageAvailability()
                let locale = Locale.autoupdatingCurrent
                let languages = await availability.supportedLanguages
                    .map { language -> [String: String] in
                        let identifier = language.minimalIdentifier
                        return [
                            "id": identifier,
                            "name": locale.localizedString(forIdentifier: identifier) ?? identifier,
                        ]
                    }
                    .sorted {
                        ($0["name"] ?? "").localizedStandardCompare($1["name"] ?? "") == .orderedAscending
                    }
                deliver(
                    ["ok": true, "languages": languages],
                    callback: callback,
                    context: context
                )
            }
        case "translate":
            guard containerView?.superview != nil else {
                deliverError(
                    code: "bridge_unavailable",
                    message: "原生翻译视图尚未准备好，请稍后重试。",
                    callback: callback,
                    context: context
                )
                return
            }
            guard let text = request.text?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !text.isEmpty else {
                deliverError(
                    code: "nothing_to_translate",
                    message: "请输入需要翻译的内容。",
                    callback: callback,
                    context: context
                )
                return
            }
            guard let targetLanguage = request.targetLanguage, !targetLanguage.isEmpty else {
                deliverError(
                    code: "target_language_required",
                    message: "请选择目标语言。",
                    callback: callback,
                    context: context
                )
                return
            }
            model.translate(
                text: text,
                sourceLanguage: request.sourceLanguage,
                targetLanguage: targetLanguage,
                callback: callback,
                context: context
            )
        default:
            deliverError(
                code: "invalid_operation",
                message: "不支持的翻译操作。",
                callback: callback,
                context: context
            )
        }
    }
}

@_cdecl("binbot_translation_attach")
public func binbotTranslationAttach(_ windowPointer: UnsafeMutableRawPointer?) -> Bool {
    guard let windowPointer else { return false }
    guard #available(macOS 15.0, *) else { return false }

    let window = Unmanaged<NSWindow>.fromOpaque(windowPointer).takeUnretainedValue()
    DispatchQueue.main.async {
        TranslationBridgeService.shared.attach(to: window)
    }
    return true
}

@_cdecl("binbot_translation_call")
public func binbotTranslationCall(
    _ requestJSON: UnsafePointer<CChar>?,
    _ callback: BinBotTranslationCallback?,
    _ context: UnsafeMutableRawPointer?
) -> Bool {
    guard let requestJSON, let callback else { return false }
    let requestString = String(cString: requestJSON)

    guard let data = requestString.data(using: .utf8),
          let request = try? JSONDecoder().decode(BridgeRequest.self, from: data) else {
        deliverError(
            code: "invalid_request",
            message: "无法解析翻译请求。",
            callback: callback,
            context: context
        )
        return true
    }

    guard #available(macOS 15.0, *) else {
        let version = ProcessInfo.processInfo.operatingSystemVersion
        deliver(
            [
                "ok": request.operation == "capability",
                "available": false,
                "code": "requires_macos_15",
                "message": "Apple 翻译需要 macOS 15 或更高版本。",
                "minimumSystemVersion": "15.0",
                "systemVersion": "\(version.majorVersion).\(version.minorVersion).\(version.patchVersion)",
            ],
            callback: callback,
            context: context
        )
        return true
    }

    DispatchQueue.main.async {
        TranslationBridgeService.shared.handle(
            request,
            callback: callback,
            context: context
        )
    }
    return true
}

private func deliver(
    _ payload: [String: Any],
    callback: BinBotTranslationCallback,
    context: UnsafeMutableRawPointer?
) {
    guard JSONSerialization.isValidJSONObject(payload),
          let data = try? JSONSerialization.data(withJSONObject: payload),
          let json = String(data: data, encoding: .utf8) else {
        "{\"ok\":false,\"code\":\"serialization_failed\",\"message\":\"翻译结果序列化失败。\"}"
            .withCString { callback($0, context) }
        return
    }
    json.withCString { callback($0, context) }
}

private func deliverError(
    code: String,
    message: String,
    callback: BinBotTranslationCallback,
    context: UnsafeMutableRawPointer?
) {
    deliver(
        ["ok": false, "code": code, "message": message],
        callback: callback,
        context: context
    )
}

@available(macOS 15.0, *)
private func translationErrorCode(_ error: Error) -> String {
    let description = String(describing: error).lowercased()
    if description.contains("notinstalled") || description.contains("not installed") {
        return "languages_not_installed"
    }
    if description.contains("unsupported") {
        return "unsupported_language_pair"
    }
    if description.contains("identify") {
        return "unable_to_identify_language"
    }
    if description.contains("cancel") {
        return "cancelled"
    }
    return "translation_failed"
}

@available(macOS 15.0, *)
private func translationErrorMessage(_ error: Error) -> String {
    let code = translationErrorCode(error)
    switch code {
    case "languages_not_installed":
        return "所需语言包尚未安装，请允许 macOS 下载后重试。"
    case "unsupported_language_pair":
        return "当前设备不支持这组翻译语言。"
    case "unable_to_identify_language":
        return "无法识别源语言，请手动选择后重试。"
    case "cancelled":
        return "翻译已取消。"
    default:
        return error.localizedDescription
    }
}
