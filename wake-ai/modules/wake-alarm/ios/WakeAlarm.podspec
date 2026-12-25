Pod::Spec.new do |s|
  s.name           = 'WakeAlarm'
  s.version        = '1.0.0'
  s.summary        = 'Alarm scheduling and ringing for WAKE AI'
  s.description    = s.summary
  s.license        = 'UNLICENSED'
  s.author         = 'WAKE AI'
  s.homepage       = 'https://github.com/avihihaviv-bit/initiaite'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/avihihaviv-bit/initiaite.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'AlarmKit'
  s.source_files = '*.swift'
  # Copied to the app's main bundle, where notification sounds are looked up.
  s.resources = 'Sounds/*.wav'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
