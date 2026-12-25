import AppKit
import Vision
guard let file = NSImage(contentsOfFile: CommandLine.arguments[1]) else { print("no screenshot"); exit(1) }
let image = file.cgImage(forProposedRect: nil, context: nil, hints: nil)!
let request = VNRecognizeTextRequest()
try VNImageRequestHandler(cgImage: image).perform([request])
for o in request.results ?? [] { print(o.topCandidates(1).first?.string ?? "") }
