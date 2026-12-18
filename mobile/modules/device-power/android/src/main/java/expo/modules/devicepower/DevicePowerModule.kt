package expo.modules.devicepower

import android.os.PowerManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DevicePowerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DevicePower")
    Function("isLowPower") {
      appContext.reactContext?.getSystemService(PowerManager::class.java)?.isPowerSaveMode
    }
  }
}
