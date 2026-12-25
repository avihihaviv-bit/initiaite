import AppKit
import Vision
let image = NSImage(contentsOfFile: CommandLine.arguments[1])!.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let request = VNRecognizeTextRequest()
try VNImageRequestHandler(cgImage: image).perform([request])
for o in request.results ?? [] { print(o.topCandidates(1).first?.string ?? "") }
