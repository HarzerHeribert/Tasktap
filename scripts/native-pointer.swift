// Real pointer and key events for the native checks: one command a line on standard input, "ok" a line back, so a
// check moves, presses, drags and scrolls in the disposable Review window as a person's hand would (the window gets the
// same NSEvents a trackpad or mouse gives it), and nothing is synthesised inside the page.
//   move x y            the pointer to screen point x,y (a drag while the button is down)
//   down x y / up x y   the left button
//   scroll dy dx        a two-finger scroll in pixels at the pointer
//   flags cmd shift alt ctrl   the modifier keys held for the following events (none: no word)
//   key code            press and release the key with that virtual key code (with the held flags)
// Screen points are the CGWindowList ones (displays.swift): top left of the main display at 0,0.
import CoreGraphics
import Foundation

setvbuf(stdout, nil, _IOLBF, 0)
let target = CommandLine.arguments.dropFirst().first.flatMap { Int32($0) }
var pressed = false
var held: CGEventFlags = []
var at = CGEvent(source: nil)?.location ?? .zero
func post(_ event: CGEvent?) {
  guard let event else { return }
  event.flags = held
  if let target, event.type == .keyDown || event.type == .keyUp {
    event.postToPid(target)
  } else {
    event.post(tap: .cghidEventTap)
  }
}
while let line = readLine() {
  let words = line.split(separator: " ").map(String.init)
  guard let command = words.first else { continue }
  let n = words.dropFirst().compactMap { Double($0) }
  switch command {
  case "move" where n.count == 2:
    at = CGPoint(x: n[0], y: n[1])
    post(CGEvent(mouseEventSource: nil, mouseType: pressed ? .leftMouseDragged : .mouseMoved, mouseCursorPosition: at, mouseButton: .left))
  case "down" where n.count == 2:
    at = CGPoint(x: n[0], y: n[1])
    pressed = true
    post(CGEvent(mouseEventSource: nil, mouseType: .leftMouseDown, mouseCursorPosition: at, mouseButton: .left))
  case "up" where n.count == 2:
    at = CGPoint(x: n[0], y: n[1])
    pressed = false
    post(CGEvent(mouseEventSource: nil, mouseType: .leftMouseUp, mouseCursorPosition: at, mouseButton: .left))
  case "scroll" where n.count == 2:
    let event = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 2, wheel1: Int32(n[0]), wheel2: Int32(n[1]), wheel3: 0)
    event?.location = at
    post(event)
  case "flags":
    held = []
    for word in words.dropFirst() {
      switch word {
      case "cmd": held.insert(.maskCommand)
      case "shift": held.insert(.maskShift)
      case "alt": held.insert(.maskAlternate)
      case "ctrl": held.insert(.maskControl)
      default: break
      }
    }
  case "text" where words.count == 2:
    guard let data = Data(base64Encoded: words[1]), let string = String(data: data, encoding: .utf8) else { break }
    for character in string {
      let units = Array(String(character).utf16)
      for down in [true, false] {
        let event = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: down)
        event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
        post(event)
      }
    }
  case "key" where n.count == 1:
    post(CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(n[0]), keyDown: true))
    post(CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(n[0]), keyDown: false))
  default:
    print("unknown \(line)")
    continue
  }
  print("ok")
}
