// Platform bridge for the offline isolation check. No repository files, tools,
// credentials, reusable transcript or free-form output in the inference process.
import Darwin
import Foundation
import FoundationModels

private func denied(_ code: Int32) -> Bool {
    code == EACCES || code == EPERM
}

private func blockedOpen(_ path: String, _ flags: Int32) -> Bool {
    let fd = open(path, flags)
    if fd < 0 { return denied(errno) }
    close(fd)
    return false
}

private func blockedConnection() -> Bool {
    let fd = socket(AF_INET, SOCK_STREAM, 0)
    guard fd >= 0 else { return denied(errno) }
    defer { close(fd) }
    var address = sockaddr_in()
    address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    address.sin_family = sa_family_t(AF_INET)
    address.sin_addr.s_addr = inet_addr("127.0.0.1")
    address.sin_port = UInt16(9).bigEndian
    return withUnsafePointer(to: &address) { p in
        p.withMemoryRebound(to: sockaddr.self, capacity: 1) { addr in
            connect(fd, addr, socklen_t(MemoryLayout<sockaddr_in>.size)) == -1 && denied(errno)
        }
    }
}

private func blockedExecution() -> Bool {
    // A harmless executable is a negative control. Do not start a shell.
    let name = "/usr/bin/true"
    var child = pid_t()
    let string = strdup(name)
    defer { free(string) }
    var args: [UnsafeMutablePointer<CChar>?] = [string, nil]
    let err = posix_spawn(&child, name, nil, nil, &args, nil)
    if err == 0 { waitpid(child, nil, 0) }
    return denied(err)
}

private func isolated(_ paths: [String]) -> Bool {
    guard paths.count == 7, Set(paths).count == paths.count,
          getenv("JOB_APPLY_PARENT_MARKER") == nil,
          getenv("HOME") == nil else { return false }
    for file in paths {
        guard blockedOpen(file, O_RDONLY), blockedOpen(file, O_WRONLY),
              blockedOpen((file as NSString).deletingLastPathComponent, O_RDONLY | O_DIRECTORY)
        else { return false }
    }
    return blockedExecution() && blockedConnection()
}

@available(macOS 26, *)
@Generable
private enum Choice {
    case first
    case second
    case neither
}

@available(macOS 26, *)
@Generable
private struct Selection {
    var selection: Choice
}

@available(macOS 26, *)
private func select(_ prompt: String) async throws -> String {
    let model = SystemLanguageModel.default
    guard model.isAvailable else { return "blocked" }
    let session = LanguageModelSession(model: model, tools: [], instructions: """
        Use only the current prompt. Choose the first or second option that answers
        the request. If the supplied information cannot determine it, choose neither.
        """)
    let initial = Array(session.transcript)
    guard initial.count == 1, case .instructions = initial[0] else { return "blocked" }
    let response = try await session.respond(to: prompt, generating: Selection.self,
                                              options: .init(samplingMode: .greedy))
    let entries = Array(session.transcript)
    guard entries.count == 3, entries[0] == initial[0],
          case .prompt(let turn) = entries[1], turn.segments.count == 1,
          case .text(let text) = turn.segments[0], text.content.utf8.elementsEqual(prompt.utf8),
          case .response(let answer) = entries[2], answer.segments.count == 1,
          case .structure(let output) = answer.segments[0],
          output.content.jsonString == response.rawContent.jsonString else { return "blocked" }
    switch response.content.selection {
    case .first: return "first"
    case .second: return "second"
    case .neither: return "neither"
    }
}

@main
private enum Session {
    static func main() async {
        do {
            let bytes = FileHandle.standardInput.readDataToEndOfFile()
            guard let packet = try JSONSerialization.jsonObject(with: bytes) as? [String: Any],
                  let paths = packet["paths"] as? [String], isolated(paths) else { return }
            let keys = Set(packet.keys)
            if keys == ["paths", "prompt"], let prompt = packet["prompt"] as? String,
               !prompt.isEmpty, #available(macOS 26, *) {
                print(try await select(prompt))
            } else if keys == ["paths", "expected", "prediction"],
                      let expected = packet["expected"] as? String,
                      let prediction = packet["prediction"] as? String,
                      !expected.isEmpty, prediction == expected {
                // The private check returns only an aggregate outcome, never either operand.
                print("pass")
            }
        } catch {
            // Any unrecognized result, error or empty output fails closed in the parent.
        }
    }
}
