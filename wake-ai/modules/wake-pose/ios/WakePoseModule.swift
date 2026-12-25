import ExpoModulesCore

public class WakePoseModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WakePose")
    View(PoseView.self) {
      Events("onPose", "onFailure")
      Prop("facing") { (view: PoseView, facing: String) in view.setFacing(facing) }
    }
  }
}
