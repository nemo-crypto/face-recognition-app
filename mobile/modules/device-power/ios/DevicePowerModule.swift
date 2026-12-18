import ExpoModulesCore
import Foundation

public class DevicePowerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("DevicePower")
    Function("isLowPower") {
      ProcessInfo.processInfo.isLowPowerModeEnabled
    }
  }
}
