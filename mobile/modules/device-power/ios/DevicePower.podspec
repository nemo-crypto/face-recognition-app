Pod::Spec.new do |s|
  s.name = 'DevicePower'
  s.version = '1.0.0'
  s.summary = 'Local read-only power mode adapter'
  s.author = 'Nemo'
  s.homepage = 'https://github.com/nemo-crypto/face-recognition-app'
  s.source = { :git => 'https://github.com/nemo-crypto/face-recognition-app.git' }
  s.license = 'UNLICENSED'
  s.platform = :ios, '16.0'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
