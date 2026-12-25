package ai.wake.pose

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WakePoseModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WakePose")
    View(PoseView::class) {
      Events("onPose", "onFailure")
      Prop("facing") { view: PoseView, facing: String -> view.setFacing(facing) }
    }
  }
}
