import AVFoundation
import ExpoModulesCore
import UIKit
import Vision

/// Camera preview plus Apple's on-device body pose request. Frames are analysed in memory and never saved or sent.
/// Results use MediaPipe's 33-landmark order so both platforms share one rep counter.
final class PoseView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
  let onPose = EventDispatcher()
  let onFailure = EventDispatcher()

  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "ai.wake.pose")
  private let previewLayer = AVCaptureVideoPreviewLayer()
  private let request = VNDetectHumanBodyPoseRequest()
  private var facing: AVCaptureDevice.Position = .front

  private static let joints: [(Int, VNHumanBodyPoseObservation.JointName)] = [
    (0, .nose), (2, .leftEye), (5, .rightEye), (7, .leftEar), (8, .rightEar),
    (11, .leftShoulder), (12, .rightShoulder), (13, .leftElbow), (14, .rightElbow), (15, .leftWrist), (16, .rightWrist),
    (23, .leftHip), (24, .rightHip), (25, .leftKnee), (26, .rightKnee), (27, .leftAnkle), (28, .rightAnkle)
  ]

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    previewLayer.session = session
    previewLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(previewLayer)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewLayer.frame = bounds
  }

  func setFacing(_ value: String) {
    let next: AVCaptureDevice.Position = value == "back" ? .back : .front
    guard next != facing else { return }
    facing = next
    if window != nil { start() }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil { start() } else { queue.async { [session] in session.stopRunning() } }
  }

  private func start() {
    let position = facing
    queue.async { [weak self] in
      guard let self else { return }
      do { try self.configure(position) } catch {
        DispatchQueue.main.async { self.onFailure(["message": error.localizedDescription]) }
        return
      }
      if !self.session.isRunning { self.session.startRunning() }
    }
  }

  private func configure(_ position: AVCaptureDevice.Position) throws {
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    session.inputs.forEach(session.removeInput)
    session.outputs.forEach(session.removeOutput)
    session.sessionPreset = .vga640x480
    guard let camera = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) ?? AVCaptureDevice.default(for: .video) else { throw NoCamera() }
    let input = try AVCaptureDeviceInput(device: camera)
    guard session.canAddInput(input) else { throw NoCamera() }
    session.addInput(input)
    let output = AVCaptureVideoDataOutput()
    output.alwaysDiscardsLateVideoFrames = true
    output.setSampleBufferDelegate(self, queue: queue)
    guard session.canAddOutput(output) else { throw NoCamera() }
    session.addOutput(output)
    // Upright and unmirrored, whichever camera is used.
    if let connection = output.connection(with: .video) {
      if connection.isVideoOrientationSupported { connection.videoOrientation = .portrait }
      if connection.isVideoMirroringSupported {
        connection.automaticallyAdjustsVideoMirroring = false
        connection.isVideoMirrored = false
      }
    }
  }

  func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
    guard let pixels = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    try? VNImageRequestHandler(cvPixelBuffer: pixels, orientation: .up).perform([request])
    var points: [Double] = []
    if let body = request.results?.first, let found = try? body.recognizedPoints(.all) {
      points = [Double](repeating: 0, count: 33 * 3)
      for (index, name) in Self.joints {
        guard let p = found[name] else { continue }
        points[index * 3] = p.location.x
        points[index * 3 + 1] = 1 - p.location.y
        points[index * 3 + 2] = Double(p.confidence)
      }
    }
    let aspect = Double(CVPixelBufferGetWidth(pixels)) / Double(CVPixelBufferGetHeight(pixels))
    let t = CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sampleBuffer)) * 1000
    DispatchQueue.main.async { [weak self] in
      guard let self, self.window != nil else { return }
      self.onPose(["points": points, "aspect": aspect, "t": t])
    }
  }
}

final class NoCamera: Exception {
  override var reason: String { "No camera is available" }
}
