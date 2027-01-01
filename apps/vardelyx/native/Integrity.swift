import CryptoKit
import DeviceCheck
import CoreNFC

class VardelyxController: CAPBridgeViewController {
    override func capacitorDidLoad() { bridge?.registerPluginInstance(VardelyxPlugin()) }
}

@objc(VardelyxPlugin)
public class VardelyxPlugin: CAPPlugin, CAPBridgedPlugin, NFCNDEFReaderSessionDelegate {
    public let identifier = "VardelyxPlugin"
    public let jsName = "Vardelyx"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "attest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readTag", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelTag", returnType: CAPPluginReturnPromise)
    ]
    private var reader: NFCNDEFReaderSession?
    private var reading: CAPPluginCall?

    @objc func attest(_ call: CAPPluginCall) {
        let service = DCAppAttestService.shared
        guard service.isSupported, let message = call.getString("message") else {
            call.reject("App Attest unavailable")
            return
        }
        let hash = Data(SHA256.hash(data: Data(message.utf8)))
        Task {
            do {
                if let key = call.getString("keyId") {
                    let proof = try await service.generateAssertion(key, clientDataHash: hash)
                    call.resolve(["token":proof.base64EncodedString(), "keyId":key])
                } else {
                    let key = try await service.generateKey()
                    let proof = try await service.attestKey(key, clientDataHash: hash)
                    call.resolve(["token":proof.base64EncodedString(), "keyId":key])
                }
            } catch { call.reject("App Attest could not verify this installation") }
        }
    }
    @objc func readTag(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.reader == nil, NFCNDEFReaderSession.readingAvailable else {
                call.reject("NFC unavailable")
                return
            }
            self.reading = call
            self.reader = NFCNDEFReaderSession(delegate:self,queue:.main,invalidateAfterFirstRead:true)
            self.reader?.alertMessage = "Hold the phone near the Vardelyx checkpoint"
            self.reader?.begin()
        }
    }
    @objc func cancelTag(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.reader?.invalidate(); call.resolve() }
    }
    public func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        guard session === reader else { return }
        reading?.reject("Scan cancelled or NFC unavailable")
        reading = nil
        reader = nil
    }
    public func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        guard session === reader else { return }
        defer { reading = nil }
        for record in messages.flatMap({ $0.records }) {
            if let text = record.wellKnownTypeTextPayload().0 {
                reading?.resolve(["text":text])
                return
            }
        }
        reading?.reject("Unreadable NFC text tag")
    }
}
