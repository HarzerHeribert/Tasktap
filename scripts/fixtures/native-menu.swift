// “The workspace”. Read the Mac menu of this check's disposable host by its PID.
import AppKit
import ApplicationServices

let arguments = CommandLine.arguments
guard arguments.count == 3, let pid = Int32(arguments[1]),
      NSRunningApplication(processIdentifier: pid)?.executableURL?.standardizedFileURL.path ==
        URL(fileURLWithPath: arguments[2]).standardizedFileURL.path else { exit(2) }
func attribute(_ element: AXUIElement, _ key: String) -> CFTypeRef? {
    var value: CFTypeRef?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &value) == .success else { return nil }
    return value
}
func children(_ element: AXUIElement) -> [AXUIElement] {
    attribute(element, "AXChildren") as? [AXUIElement] ?? []
}
let app = AXUIElementCreateApplication(pid)
guard let bar = attribute(app, "AXMenuBar") else { exit(3) }
var items: [[String: String]] = []
for heading in children(bar as! AXUIElement) {
    for menu in children(heading) {
        for item in children(menu) {
            guard let title = attribute(item, "AXTitle") as? String,
                  let key = attribute(item, "AXMenuItemCmdChar") as? String,
                  let flags = attribute(item, "AXMenuItemCmdModifiers") as? Int else { continue }
            let modifiers = [(4,"⌃"),(2,"⌥"),(1,"⇧")].filter { flags & $0.0 != 0 }.map { $0.1 }.joined()
            items.append(["name":title, "key":modifiers + (flags & 8 == 0 ? "⌘" : "") + key])
        }
    }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: items))
